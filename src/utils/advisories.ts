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
}
