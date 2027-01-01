import { CORRIDOR_STATIONS } from '../data/mumbaiTransitData.js';

const normalize = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ');
const stations = Object.values(CORRIDOR_STATIONS).flat().map(normalize);
const feedPrefix = /^\[(?:best(?: bus)?|(?:central|western|harbour|trans-harbour)(?: line)?)\]\s*/;

interface Incident {
  incidentId?: string;
  corridor: string;
  summary: string;
  rawText?: string;
  timeWindow: string | { start: string; end: string };
  severity: string;
}

function incidentKey(item: Incident): string {
  if (item.incidentId?.trim()) return JSON.stringify(['id', item.incidentId.trim()]);

  // Compare the full text when available, not the truncated display summary.
  const summary = normalize(item.rawText ?? item.summary).replace(feedPrefix, '').replace(/[.!]+$/, '');
  const window = typeof item.timeWindow === 'string'
    ? item.timeWindow : item.timeWindow.start + '-' + item.timeWindow.end;
  // A generic report like "Service delayed" cannot identify a shared incident.
  const words = ' ' + summary.replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';
  const located = stations.some(name => words.includes(' ' + name + ' '));
  return JSON.stringify([located ? '' : item.corridor, summary, normalize(window)]);
}

const TIME = /\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)\b|\b(\d{1,2}):(\d{2})\b/g;
const toWords = (text: string) => text.replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const stationWords = [...new Set(stations.map(toWords))].sort((a, b) => b.length - a.length);
const STATION = new RegExp(`(?<![^ ])(?:${stationWords.join('|')})(?![^ ])`, 'g');

// Words that change what a notice says, even when everything else is the same.
const DECISIVE = /^(?:no|not|up|down|dn|fast|slow|over|end|ended|ends|today|tomorrow|tonight|(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|(?:toward|cancel|lift|restor|resol|clear|resum|normal|complet|extend|postpon|resched|revis|partial)[a-z]*)$/;
// Chat and announcement filler.
const FILLER = new Set(('a an the is are was be been will at on in of for to from and between near due station stn line railway '
  + 'attention alert update important notice advisory please pls plz note kindly commuters passengers all guys fyi '
  + 'forwarded fwd fw forward share reported take place').split(' '));

interface Fingerprint {
  /** Details that must match exactly for two notices to be the same. */
  facts: string;
  words: Set<string>;
  /** Names both a place and a time window, so small wording differences are safe to ignore. */
  specific: boolean;
}

function fingerprint(item: Incident): Fingerprint {
  const times = new Set<number>();
  const takeTimes = (text: string) => text.replace(TIME, (_match, h12, m12, half, h24, m24) => {
    times.add(half ? (Number(h12) % 12 + (half === 'pm' ? 12 : 0)) * 60 + Number(m12 ?? 0) : Number(h24) * 60 + Number(m24));
    return ' ';
  });
  const window = typeof item.timeWindow === 'string'
    ? item.timeWindow : `${item.timeWindow.start} - ${item.timeWindow.end}`;
  const windowLabel = toWords(takeTimes(normalize(window))).replace(/\bto\b/, '').trim();

  const places: string[] = [];
  const text = toWords(takeTimes(normalize(item.rawText ?? item.summary).replace(feedPrefix, '')))
    .replace(STATION, name => { if (!places.includes(name)) places.push(name); return ' '; })
    .replace(/\bmegablock/g, 'mega block');

  const decisive = new Set<string>();
  const words = new Set<string>();
  for (const word of text.split(/\s+/)) {
    if (!word || FILLER.has(word)) continue;
    const stem = word.length > 4 ? word.replace(/(?:ed|ing|s)$/, '').replace(/ll$/, 'l') : word;
    if (/\d/.test(word) || DECISIVE.test(word)) decisive.add(stem);
    else words.add(stem);
  }
  return {
    facts: JSON.stringify([item.corridor, windowLabel, places, [...times].sort((a, b) => a - b), [...decisive].sort()]),
    words,
    specific: places.length > 0 && times.size > 1,
  };
}

const MIN_SIMILARITY = 0.6;

function sameWording(a: Fingerprint, b: Fingerprint): boolean {
  const shared = [...a.words].filter(word => b.words.has(word)).length;
  const total = a.words.size + b.words.size;
  // A vague notice could be about anything, so only the same words count as a repeat.
  if (!a.specific || !b.specific) return shared * 2 === total;
  return total === 0 || (2 * shared) / total >= MIN_SIMILARITY;
}

/**
 * Collapses repeated notices about one incident, including lightly reworded copies.
 * Call after route filtering so a duplicate from another line cannot hide a relevant report.
 */
export function uniqueIncidents<T extends Incident>(reports: T[]): T[] {
  const unique: T[] = [];
  const byKey = new Map<string, number>();
  const byFacts = new Map<string, { index: number; print: Fingerprint }[]>();
  const rank: Record<string, number> = { LOW: 1, MEDIUM: 2, HIGH: 3 };
  for (const report of reports) {
    const key = incidentKey(report);
    let index = byKey.get(key);
    // An incident ID is authoritative, so wording never overrides it.
    if (index === undefined && !report.incidentId?.trim()) {
      const print = fingerprint(report);
      const candidates = byFacts.get(print.facts) ?? [];
      index = candidates.find(candidate => sameWording(candidate.print, print))?.index;
      if (index === undefined) byFacts.set(print.facts, [...candidates, { index: unique.length, print }]);
    }
    if (index === undefined) {
      index = unique.push(report) - 1;
    } else if (rank[report.severity] > rank[unique[index].severity]) {
      unique[index] = report;
    }
    byKey.set(key, index);
  }
  return unique;
}

export type SeverityLevel = "normal" | "minor" | "major" | "critical";
export type Corridor = "central" | "western" | "harbour" | "trans-harbour" | "best";

export interface NormalizedAdvisory {
  id: string;
  corridor: Corridor;
  station: string;
  severity: SeverityLevel;
  summary: string;
  source: "rail" | "best" | "snapshot";
  updatedAtIST: string;
  updatedAtMs: number;
}

const SEVERITY_RANK: Record<SeverityLevel, number> = {
  normal: 0,
  minor: 1,
  major: 2,
  critical: 3,
};

export function formatIST(ms: number = Date.now()): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date(ms));
}

export function getHighestSeverity(levels: SeverityLevel[]): SeverityLevel {
  if (!levels.length) return "normal";
  return levels.reduce((highest, current) =>
    SEVERITY_RANK[current] > SEVERITY_RANK[highest] ? current : highest
  );
}

export function normalizeText(value: string): string {
  return (value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function buildAdvisoryId(advisory: Pick<NormalizedAdvisory, "corridor" | "station" | "summary">): string {
  return `${normalizeText(advisory.corridor)}|${normalizeText(advisory.station)}|${normalizeText(advisory.summary)}`;
}

export function deduplicateAdvisories(items: NormalizedAdvisory[]): NormalizedAdvisory[] {
  const seen = new Map<string, NormalizedAdvisory>();
  for (const item of items) {
    const key = item.id || buildAdvisoryId(item);
    const existing = seen.get(key);
    if (!existing || item.updatedAtMs > existing.updatedAtMs) {
      seen.set(key, { ...item, id: key });
    }
  }
  return Array.from(seen.values());
}
