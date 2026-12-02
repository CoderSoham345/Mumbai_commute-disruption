import type { AnalysisResult, ScheduleRow, CommuteModeFilter, SeverityType, CorridorType } from '../types/commute';
import { BEST_BUS_ROUTES, CORRIDOR_STATIONS, SUNDAY_MEGA_BLOCK_PACK, WEEKDAY_PEAK_PACK } from '../data/mumbaiTransitData';

export { CORRIDOR_STATIONS, SUNDAY_MEGA_BLOCK_PACK, WEEKDAY_PEAK_PACK };
export const QUICK_PRESETS = [
  { label: 'Sunday Mega-Block Test: Bhandup → CSMT', origin: 'Bhandup', destination: 'CSMT', time: '12:30 PM', packet: SUNDAY_MEGA_BLOCK_PACK },
  { label: 'Morning Rush Peak: Bhandup → CSMT', origin: 'Bhandup', destination: 'CSMT', time: '08:45 AM', packet: WEEKDAY_PEAK_PACK },
  { label: 'BEST Feeder: Bhandup Station (W) → Powai IIT', origin: 'Bhandup Station (W)', destination: 'Powai IIT Main Gate', time: '09:00 AM', packet: SUNDAY_MEGA_BLOCK_PACK },
];

export const parseClock = (value: string): number | null => {
  const match = /^(0[1-9]|1[0-2]):([0-5]\d)\s(AM|PM)$/i.exec(value.trim());
  if (!match) return null;
  let hour = Number(match[1]) % 12;
  if (match[3].toUpperCase() === 'PM') hour += 12;
  return hour * 60 + Number(match[2]);
};
const formatClock = (minutes: number) => {
  const n = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(n / 60);
  return `${String(h % 12 || 12).padStart(2, '0')}:${String(n % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
const corridorOrder: Record<string, CorridorType> = {
  'Central Line': 'Central', 'Western Line': 'Western', 'Harbour Line': 'Harbour', 'BEST Bus Hubs & Corridors': 'BEST',
};
const stationCorridors = new Map<string, CorridorType[]>();
for (const [line, stations] of Object.entries(CORRIDOR_STATIONS)) for (const station of stations) {
  const list = stationCorridors.get(station.toLowerCase()) ?? [];
  list.push(corridorOrder[line] ?? 'General'); stationCorridors.set(station.toLowerCase(), list);
}
const inferCorridor = (text: string): CorridorType => {
  const t = text.toLowerCase();
  if (/\bbest\b|\bbus\b|route\s*(398|496|311|a-422)/i.test(t)) return 'BEST';
  if (/western|churchgate|borivali|goregaon/.test(t)) return 'Western';
  if (/harbour|mankhurd|vashi|panvel/.test(t)) return 'Harbour';
  if (/trans.harbour|airoli/.test(t)) return 'Trans-Harbour';
  return 'Central';
};
const inferSeverity = (text: string): SeverityType => /block/i.test(text) ? 'Block' : /cancel|suspend/i.test(text) ? 'Cancellation' : /divert|rerout/i.test(text) ? 'Diversion' : /delay|slow|snag|bunch/i.test(text) ? 'Delay' : 'Maintenance';
function extractWindow(text: string): { start: string; end: string } | null {
  const times = [...text.matchAll(/\b(?:0?[1-9]|1[0-2]):[0-5]\d\s?(?:AM|PM)\b/gi)].map(m => m[0].replace(/\s+/g, ' ').toUpperCase());
  if (times.length < 2) return null;
  // Canonicalize to the strict API clock form.
  const canon = times.slice(0, 2).map(t => { const m = /^(\d{1,2}):(\d{2})\s?(AM|PM)$/.exec(t)!; return `${m[1].padStart(2, '0')}:${m[2]} ${m[3]}`; });
  return { start: canon[0], end: canon[1] };
}
const segmentFor = (text: string) => {
  const m = /between\s+(.+?)\s+and\s+(.+?)(?=\s+(?:from|on|during|causing)|[.;]|$)/i.exec(text);
  return m ? { from: m[1].trim(), to: m[2].trim() } : null;
};
const stationIndex = (station: string, corridor: CorridorType) => {
  const line = Object.entries(corridorOrder).find(([, c]) => c === corridor)?.[0];
  return line ? CORRIDOR_STATIONS[line].findIndex(s => s.toLowerCase() === station.toLowerCase()) : -1;
};

export interface AnalyzeInput { origin: string; destination: string; departure_time: string; buffer_minutes?: number; mode?: CommuteModeFilter; advisories_text?: string; tone?: 'casual' | 'formal'; }
export function analyzeCommuteLocal(request: AnalyzeInput): AnalysisResult {
  const dep = parseClock(request.departure_time);
  if (dep === null) throw new Error('departure_time must use HH:MM AM/PM format');
  const buffer = request.buffer_minutes ?? 30;
  if (!Number.isInteger(buffer) || buffer < 0 || buffer > 240) throw new Error('buffer_minutes must be an integer from 0 to 240');
  const mode = request.mode ?? 'All';
  const raw = request.advisories_text?.trim() || SUNDAY_MEGA_BLOCK_PACK;
  const chunks = raw.split(/\n\s*\n|\n?---\n?/).map(s => s.trim()).filter(Boolean);
  const matchedAlerts: AnalysisResult['matchedAlerts'] = [];
  const filteredAlerts: AnalysisResult['filteredAlerts'] = [];
  const originCorridors = stationCorridors.get(request.origin.toLowerCase()) ?? [];
  const destinationCorridors = stationCorridors.get(request.destination.toLowerCase()) ?? [];
  const sharedCorridors = originCorridors.filter(c => destinationCorridors.includes(c));
  const routeCorridors = new Set(sharedCorridors.length ? sharedCorridors : [...originCorridors, ...destinationCorridors]);
  for (const [i, text] of chunks.entries()) {
    const corridor = inferCorridor(text), window = extractWindow(text), segment = segmentFor(text);
    const item = { id: `adv-${i + 1}`, rawText: text, corridor, severity: inferSeverity(text), affectedSegment: segment ?? { from: '', to: '' }, timeWindow: { start: window?.start ?? '', end: window?.end ?? '', isSpecified: Boolean(window) }, summary: text.slice(0, 120) };
    let reason: string | null = null;
    if (window) {
      const a = parseClock(window.start)!, b = parseClock(window.end)!;
      const from = Math.max(0, dep - buffer), to = dep + buffer;
      if (!(from <= b && to >= a)) reason = 'Outside Travel Window';
    }
    if (!reason && mode === 'Train' && corridor === 'BEST' || !reason && mode === 'BEST' && corridor !== 'BEST') reason = 'Different Corridor';
    if (!reason && corridor !== 'BEST' && routeCorridors.size && !routeCorridors.has(corridor)) reason = 'Different Corridor';
    if (!reason && segment && request.destination) {
      const fromIdx = stationIndex(segment.from, corridor), toIdx = stationIndex(segment.to, corridor);
      const originIdx = stationIndex(request.origin, corridor), destIdx = stationIndex(request.destination, corridor);
      if (fromIdx >= 0 && toIdx >= 0 && originIdx >= 0 && destIdx >= 0) {
        const lowRoute = Math.min(originIdx, destIdx), highRoute = Math.max(originIdx, destIdx);
        const lowAlert = Math.min(fromIdx, toIdx), highAlert = Math.max(fromIdx, toIdx);
        if (highAlert < lowRoute || lowAlert > highRoute) reason = 'Beyond Destination';
      }
    }
    if (reason) filteredAlerts.push({ ...item, ignoreReason: reason });
    else matchedAlerts.push({ ...item, isRelevant: true, matchReason: `${corridor} corridor and travel window match ${request.origin} → ${request.destination}` });
  }
  const impacted = matchedAlerts.length > 0;
  const timeShifts = [-20, 0, 20, 45].map((offset, i) => ({ label: ['Leave 20 mins earlier', 'Leave at selected time', 'Leave 20 mins later', 'Leave 45 mins later'][i], offsetMinutes: offset, departureTime: formatClock(dep + offset), arrivalTime: formatClock(dep + offset + 50 + (impacted && i === 1 ? 25 : 0)), delayMins: impacted && i === 1 ? 25 : 0, status: impacted && i === 1 ? 'Hits Block' as const : 'Avoids Block' as const, isBestWindow: false }));
  const best = timeShifts.find(o => o.status === 'Avoids Block') ?? timeShifts[0]; best.isBestWindow = true;
  const schedules: ScheduleRow[] = [];
  if (mode !== 'BEST') for (let i = 0; i < 4; i++) {
    const time = formatClock(dep + (i - 1) * 15), blocked = impacted && i === 2;
    schedules.push({ id: `train-${request.origin}-${request.destination}-${i}`, mode: 'Train', lineOrRoute: `${i % 2 ? 'Slow' : 'Fast'} Local · ${i + 1}`, trainType: i % 2 ? 'Slow' : 'Fast', scheduledDeparture: time, adjustedDeparture: time, durationMins: 45, adjustedDurationMins: blocked ? 70 : 45, status: blocked ? 'Cancelled' : 'Available', statusNote: blocked ? 'Affected by matched advisory' : 'Scheduled service', platformOrFrequency: `Platform ${(i % 3) + 1}` });
  }
  if (mode !== 'Train') BEST_BUS_ROUTES.forEach((bus, i) => schedules.push({ id: `best-${bus.routeNo}-${request.origin}-${request.destination}`, mode: 'BEST', lineOrRoute: `${bus.routeNo} (${bus.name})`, scheduledDeparture: formatClock(dep + i * 12), adjustedDeparture: formatClock(dep + i * 12), durationMins: bus.durationMins, adjustedDurationMins: bus.durationMins, status: 'Available', statusNote: bus.frequency, platformOrFrequency: bus.frequency, stopByStop: bus.stops.map((station, j) => ({ station, timeOffsetMins: j * 10 })) }));
  const rerouteOptions = [
    { name: 'Fast Local', type: 'Train' as const, travelTimeMins: 45, delayMins: impacted ? 10 : 0, disruptionExposure: 'Low' as const, tradeOff: 'Faster rail alternative where available.' },
    { name: 'BEST bus route', type: 'BEST' as const, travelTimeMins: 55, delayMins: 0, disruptionExposure: 'None' as const, tradeOff: 'Avoids railway disruptions; road traffic may vary.' },
  ];
  const verdict = impacted ? 'REROUTE NEEDED' as const : 'NO IMPACT' as const;
  const ping = impacted ? `Commute ${request.origin} to ${request.destination}: disruption detected. Consider a reroute.` : `Commute ${request.origin} to ${request.destination}: no matching disruption found.`;
  return { verdict, estimatedDelay: impacted ? '+25m' : '0 mins', matchedCount: matchedAlerts.length, filteredCount: filteredAlerts.length, explanation: impacted ? `${matchedAlerts.length} advisory matches the route and departure window.` : 'No advisory matches this route and departure window.', alternativeAction: impacted ? 'Consider Fast Local or a BEST alternative.' : 'Proceed as planned.', matchedAlerts, filteredAlerts, schedules, mapAlerts: matchedAlerts.map(a => ({ from: a.affectedSegment.from, to: a.affectedSegment.to, corridor: a.corridor, severity: a.severity })), timeShifts, reroutes: rerouteOptions, statusPingMessage: { casual: ping, formal: ping }, engineMode: 'Backend API' };
}

export async function analyzeCommuteClient(input: { origin: string; destination: string; travelTime: string; bufferMinutes: number; modeFilter: CommuteModeFilter; advisoriesText: string; tone: 'casual' | 'formal'; useBackend: boolean; backendBaseUrl: string }): Promise<AnalysisResult> {
  const payload = { origin: input.origin, destination: input.destination, departure_time: input.travelTime, buffer_minutes: input.bufferMinutes, mode: input.modeFilter, advisories_text: input.advisoriesText, tone: input.tone };
  if (input.useBackend) try {
    const response = await fetch(`${input.backendBaseUrl.replace(/\/+$/, '')}/api/analyze`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    if (!response.ok) throw new Error(`API returned ${response.status}`);
    return normalizeApiResult(await response.json());
  } catch (error) { console.warn('Backend unavailable; using local analyzer.', error); }
  return { ...analyzeCommuteLocal({ ...payload }), engineMode: input.useBackend ? 'fallback' : 'Client Preview' };
}
function normalizeApiResult(data: any): AnalysisResult {
  return { ...data, matchedAlerts: data.matched_alerts, filteredAlerts: data.filtered_noise, timeShifts: data.time_shift_options, reroutes: data.reroute_options, statusPingMessage: { casual: data.status_ping?.casual ?? data.status_ping, formal: data.status_ping?.formal ?? data.status_ping }, mapAlerts: data.map_alerts ?? [], engineMode: 'Backend API' };
}
export const analyzeCommute = analyzeCommuteClient;
export async function testBackendConnection(baseUrl: string) { try { return (await fetch(`${baseUrl.replace(/\/+$/, '')}/api/health`)).ok; } catch { return false; } }
