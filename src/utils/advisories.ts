 fix/52-deduplicate-incidents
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

// Call after route filtering so a duplicate from another line cannot hide a relevant report.
export function uniqueIncidents<T extends Incident>(reports: T[]): T[] {
  const unique = new Map<string, T>();
  const rank: Record<string, number> = { LOW: 1, MEDIUM: 2, HIGH: 3 };
  for (const report of reports) {
    const key = incidentKey(report);
    const previous = unique.get(key);
    if (!previous || rank[report.severity] > rank[previous.severity]) {
      unique.set(key, report);
    }
  }
  return [...unique.values()];

﻿export type SeverityLevel = "normal" | "minor" | "major" | "critical";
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
 main
}
