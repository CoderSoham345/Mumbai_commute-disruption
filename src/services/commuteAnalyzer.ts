 feat/20-station-access-advisories
import type { AnalysisResult, ScheduleRow, CommuteModeFilter, SeverityType, CorridorType, StationAccessAdvisory } from '../types/commute';

import type { AnalysisResult, ScheduleRow, CommuteModeFilter, SeverityType, CorridorType, BestBusRoute, FeederAssessment } from '../types/commute';

import { BEST_BUS_ROUTES, CORRIDOR_STATIONS, SUNDAY_MEGA_BLOCK_PACK, WEEKDAY_PEAK_PACK } from '../data/mumbaiTransitData';

import { uniqueIncidents } from '../utils/advisories.js';

export { CORRIDOR_STATIONS, SUNDAY_MEGA_BLOCK_PACK, WEEKDAY_PEAK_PACK };
export const QUICK_PRESETS = [
  { label: 'Sunday Mega-Block Test: Bhandup → CSMT', origin: 'Bhandup', destination: 'CSMT', time: '12:30 PM', packet: SUNDAY_MEGA_BLOCK_PACK },
  { label: 'Morning Rush Peak: Bhandup → CSMT', origin: 'Bhandup', destination: 'CSMT', time: '08:45 AM', packet: WEEKDAY_PEAK_PACK },
  { label: 'BEST Feeder: Bhandup Station (W) → Powai IIT', origin: 'Bhandup Station (W)', destination: 'Powai IIT Main Gate', time: '09:00 AM', packet: SUNDAY_MEGA_BLOCK_PACK },
];

export function normalizeTimeInput(raw: string): number | null {
  const value = raw.trim();
  const twelve = /^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i.exec(value);
  if (twelve) return (Number(twelve[1]) % 12 + (twelve[3].toUpperCase() === 'PM' ? 12 : 0)) * 60 + Number(twelve[2]);
  if (value === '24:00') return 0;
  const twentyFour = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return twentyFour ? Number(twentyFour[1]) * 60 + Number(twentyFour[2]) : null;
}
export const parseClock = normalizeTimeInput;

// Disruption intervals are start-inclusive and end-exclusive.
export function overlapsTravelWindow(departure: number, buffer: number, start: number, end: number): boolean {
  if (start === end) return false;
  const finish = end < start ? end + 1440 : end;
  return [-1440, 0, 1440].some(offset =>
    departure + buffer >= start + offset && departure - buffer < finish + offset
  );
}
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
  const times = [...text.matchAll(/(?<![\w:])\d{1,2}:\d{1,2}(?:\s*(?:AM|PM))?(?![\w:])/gi)];
  if (times.length < 2) return null;
  return { start: times[0][0], end: times[1][0] };
}
const segmentFor = (text: string) => {
  const m = /between\s+(.+?)\s+and\s+(.+?)(?=\s+(?:from|on|during|causing)|[.;]|$)/i.exec(text);
  return m ? { from: m[1].trim(), to: m[2].trim() } : null;
};
const stationIndex = (station: string, corridor: CorridorType) => {
  const line = Object.entries(corridorOrder).find(([, c]) => c === corridor)?.[0];
  return line ? CORRIDOR_STATIONS[line].findIndex(s => s.toLowerCase() === station.toLowerCase()) : -1;
};

export const stationCurbs = [
  {
    id: 'dadar-fob',
    station: 'Dadar',
    restriction: 'FOB one-way movement',
    accessPoint: 'Foot overbridge',
    message: 'Follow the marked one-way pedestrian flow. Avoid moving against the crowd.',
    start: '07:00 AM',
    end: '11:00 AM',
  },
  {
    id: 'kurla-gate',
    station: 'Kurla',
    restriction: 'Entry/exit gate crowd control',
    accessPoint: 'Station entry and exit gates',
    message: 'Allow extra time for gate queues and follow station staff directions.',
    start: '07:00 AM',
    end: '11:00 AM',
  },
  {
    id: 'csmt-access',
    station: 'CSMT',
    restriction: 'Concourse crowd management',
    accessPoint: 'Main station entrances',
    message: 'Use designated entry and exit routes and allow additional interchange time.',
    start: '07:00 AM',
    end: '11:00 AM',
  },
  {
    id: 'andheri-skywalk',
    station: 'Andheri',
    restriction: 'Skywalk access restriction',
    accessPoint: 'Station skywalk',
    message: 'Check station signage for permitted skywalk access and alternate pedestrian routes.',
    start: '07:00 AM',
    end: '11:00 AM',
  },
] as const;

function getStationAccessAdvisories(
  origin: string,
  destination: string,
  routeCorridors: Set<CorridorType>,
  departureMinutes: number,
  bufferMinutes: number,
): StationAccessAdvisory[] {
  return stationCurbs.filter((curb) => {
    const stationRoutes = stationCorridors.get(curb.station.toLowerCase()) ?? [];

    const isOnRoute = stationRoutes.some((corridor) => {
      if (!routeCorridors.has(corridor)) return false;

      const stationPosition = stationIndex(curb.station, corridor);
      const originPosition = stationIndex(origin, corridor);
      const destinationPosition = stationIndex(destination, corridor);

      if (stationPosition < 0 || originPosition < 0 || destinationPosition < 0) {
        return false;
      }

      return stationPosition >= Math.min(originPosition, destinationPosition)
        && stationPosition <= Math.max(originPosition, destinationPosition);
    });

    if (!isOnRoute) return false;

    const start = parseClock(curb.start)!;
    const end = parseClock(curb.end)!;

    return departureMinutes + bufferMinutes >= start
      && departureMinutes - bufferMinutes <= end;
  }).map((curb) => ({
    id: curb.id,
    station: curb.station,
    restriction: curb.restriction,
    accessPoint: curb.accessPoint,
    message: curb.message,
    activeWindow: {
      start: curb.start,
      end: curb.end,
    },
    source: 'curated-demo' as const,
  }));
}

const ROUTE_PEAK_BUFFERS: Record<string, number> = {
  '398 Ltd': 12,
  '496 Ltd': 16,
  '311': 14,
  'A-422': 18,
};

/**
 * Estimates peak-hour road congestion buffer (in minutes) for BEST feeder legs
 * during Mumbai rush hours (8:30 AM–11:00 AM and 5:30 PM–9:00 PM).
 */
export function calculateFeederBuffer(routeId: string, departureMinutes: number): number {
  const normalized = ((departureMinutes % 1440) + 1440) % 1440;
  const isMorningRush = normalized >= 8 * 60 + 30 && normalized <= 11 * 60;
  const isEveningRush = normalized >= 17 * 60 + 30 && normalized <= 21 * 60;
  if (!isMorningRush && !isEveningRush) return 0;
  return ROUTE_PEAK_BUFFERS[routeId] ?? 10;
}

const normalizeStop = (name: string) => name.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/\b(station|depot)\b/g, ' ').replace(/\s+/g, ' ').trim();
const STATUS_RANK = { ACTIVE: 0, DIVERTED: 1, CURTAILED: 2 } as const;

/**
 * Assesses every BEST feeder against the selected trip and ranks them: ACTIVE first, then DIVERTED,
 * then CURTAILED. A CURTAILED route whose currently served stops no longer reach the trip's origin or
 * destination is marked servesTrip=false and is never recommended. Only routes that run between the
 * trip's endpoints are candidates; when none do, every route is a generic candidate.
 */
export function assessBestFeeders(origin: string, destination: string, routes: BestBusRoute[] = BEST_BUS_ROUTES): FeederAssessment[] {
  const o = normalizeStop(origin), d = normalizeStop(destination);
  const has = (stops: string[], stop: string) => stops.some(s => normalizeStop(s) === stop);
  const direct = routes.filter(r => has(r.stops, o) && has(r.stops, d));
  const candidates = direct.length ? direct : routes;
  const assessed: FeederAssessment[] = routes.map(route => {
    const servedStops = route.status === 'CURTAILED' ? (route.servedStops ?? route.stops) : route.stops;
    const isCandidate = candidates.includes(route);
    const servesTrip = !(direct.length && isCandidate) || (has(servedStops, o) && has(servedStops, d));
    const dropped = route.stops.filter(s => !servedStops.includes(s));
    const note = route.status === 'CURTAILED'
      ? (servesTrip ? 'Curtailed: now runs only to ' + servedStops[servedStops.length - 1] + (dropped.length ? ' (no service to ' + dropped.join(', ') + ')' : '') + '.' : 'Curtailed: no longer reaches ' + (has(servedStops, d) ? origin : destination) + '. Not recommended for this trip.')
      : route.status === 'DIVERTED' && route.diversion
      ? 'Diverted via ' + route.diversion.via + ' (' + route.diversion.reason + '). Allow extra travel time.'
      : 'Running on the normal route.';
    return { routeNo: route.routeNo, name: route.name, serviceType: route.serviceType, status: route.status, servedStops, diversion: route.diversion, servesTrip, recommended: false, note };
  });
  const order = (a: FeederAssessment) => STATUS_RANK[a.status] + (a.servesTrip ? 0 : 10) + (candidates.some(r => r.routeNo === a.routeNo) ? 0 : 5);
  const ranked = assessed.map((a, i) => ({ a, i })).sort((x, y) => order(x.a) - order(y.a) || x.i - y.i).map(x => x.a);
  const pick = ranked.find(a => a.servesTrip && candidates.some(r => r.routeNo === a.routeNo));
  if (pick) pick.recommended = true;
  return ranked;
}

export interface AnalyzeInput { origin: string; destination: string; departure_time: string; buffer_minutes?: number; mode?: CommuteModeFilter; advisories_text?: string; tone?: 'casual' | 'formal'; }
export function analyzeCommuteLocal(request: AnalyzeInput): AnalysisResult {
  if (request.origin.trim().toLowerCase() === request.destination.trim().toLowerCase()) {
    throw new Error('origin and destination must be different');
  }
  const dep = parseClock(request.departure_time);
  if (dep === null) throw new Error('departure_time must use a valid 12-hour or 24-hour clock');
  const buffer = request.buffer_minutes ?? 30;
  if (!Number.isInteger(buffer) || buffer < 0 || buffer > 240) throw new Error('buffer_minutes must be an integer from 0 to 240');
  const mode = request.mode ?? 'All';
  const raw = request.advisories_text?.trim() || SUNDAY_MEGA_BLOCK_PACK;
  const chunks = raw.split(/\n\s*\n|\n?---\n?/).map(s => s.trim()).filter(Boolean);
  const relevant: AnalysisResult['matchedAlerts'] = [];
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
      const a = normalizeTimeInput(window.start), b = normalizeTimeInput(window.end);
      if (a === null || b === null) reason = 'Invalid Time Window';
      else if (!overlapsTravelWindow(dep, buffer, a, b)) reason = 'Outside Travel Window';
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
    else relevant.push({ ...item, isRelevant: true, matchReason: `${corridor} corridor and travel window match ${request.origin} → ${request.destination}` });
  }
  const matchedAlerts = uniqueIncidents(relevant);
  const impacted = matchedAlerts.length > 0;
  const timeShifts = [-20, 0, 20, 45].map((offset, i) => ({ label: ['Leave 20 mins earlier', 'Leave at selected time', 'Leave 20 mins later', 'Leave 45 mins later'][i], offsetMinutes: offset, departureTime: formatClock(dep + offset), arrivalTime: formatClock(dep + offset + 50 + (impacted && i === 1 ? 25 : 0)), delayMins: impacted && i === 1 ? 25 : 0, status: impacted && i === 1 ? 'Hits Block' as const : 'Avoids Block' as const, isBestWindow: false }));
  const best = timeShifts.find(o => o.status === 'Avoids Block') ?? timeShifts[0]; best.isBestWindow = true;
  const schedules: ScheduleRow[] = [];
  if (mode !== 'BEST') for (let i = 0; i < 4; i++) {
    const time = formatClock(dep + (i - 1) * 15), blocked = impacted && i === 2;
    schedules.push({ id: `train-${request.origin}-${request.destination}-${i}`, mode: 'Train', lineOrRoute: `${i % 2 ? 'Slow' : 'Fast'} Local · ${i + 1}`, trainType: i % 2 ? 'Slow' : 'Fast', scheduledDeparture: time, adjustedDeparture: time, durationMins: 45, adjustedDurationMins: blocked ? 70 : 45, status: blocked ? 'Cancelled' : 'Available', statusNote: blocked ? 'Affected by matched advisory' : 'Scheduled service', platformOrFrequency: `Platform ${(i % 3) + 1}` });
  }
  const feederRoutes = assessBestFeeders(request.origin, request.destination);
  if (mode !== 'Train') feederRoutes.forEach((feeder, i) => {
    const bus = BEST_BUS_ROUTES.find(r => r.routeNo === feeder.routeNo)!;
    const status: ScheduleRow['status'] = feeder.status === 'DIVERTED' ? 'Diverted' : !feeder.servesTrip ? 'Cancelled' : 'Available';
    const statusNote = feeder.status === 'ACTIVE' ? bus.frequency : `${feeder.note} ${bus.frequency}`;
    schedules.push({ id: `best-${bus.routeNo}-${request.origin}-${request.destination}`, mode: 'BEST', lineOrRoute: `${bus.routeNo} (${bus.name})`, scheduledDeparture: formatClock(dep + i * 12), adjustedDeparture: formatClock(dep + i * 12), durationMins: bus.durationMins, adjustedDurationMins: bus.durationMins, status, statusNote, serviceType: bus.serviceType, routeStatus: bus.status, platformOrFrequency: bus.frequency, stopByStop: feeder.servedStops.map((station, j) => ({ station, timeOffsetMins: j * 10 })) });
  });
  const recommendedFeeder = feederRoutes.find(f => f.recommended);
  const feederBuffer = recommendedFeeder ? calculateFeederBuffer(recommendedFeeder.routeNo, dep) : 0;
  const bestOption = recommendedFeeder
    ? { name: `BEST bus ${recommendedFeeder.routeNo}`, type: 'BEST' as const, travelTimeMins: 55 + feederBuffer, delayMins: feederBuffer, peakBufferMins: feederBuffer, disruptionExposure: recommendedFeeder.status === 'DIVERTED' ? 'Medium' as const : 'None' as const, feederRouteNo: recommendedFeeder.routeNo, feederServiceType: recommendedFeeder.serviceType, feederStatus: recommendedFeeder.status,
        tradeOff: recommendedFeeder.status === 'DIVERTED' ? `Route ${recommendedFeeder.routeNo} is diverted: ${recommendedFeeder.note}` : feederBuffer > 0 ? `Avoids railway disruptions; includes +${feederBuffer}m peak-hour road congestion buffer.` : 'Avoids railway disruptions; road traffic may vary.' }
    : { name: 'BEST bus route', type: 'BEST' as const, travelTimeMins: 55, delayMins: 0, peakBufferMins: 0, disruptionExposure: 'High' as const, tradeOff: 'No BEST feeder currently serves this trip (affected routes are curtailed). Use rail or another route.' };
  const rerouteOptions = [
    { name: 'Fast Local', type: 'Train' as const, travelTimeMins: 45, delayMins: impacted ? 10 : 0, disruptionExposure: 'Low' as const, tradeOff: 'Faster rail alternative where available.' },
    bestOption,
  ];
  const stationAccessAdvisories = getStationAccessAdvisories(
    request.origin,
    request.destination,
    routeCorridors,
    dep,
    buffer,
  );
  const verdict = impacted ? 'REROUTE NEEDED' as const : 'NO IMPACT' as const;
  const ping = impacted ? `Commute ${request.origin} to ${request.destination}: disruption detected. Consider a reroute.` : `Commute ${request.origin} to ${request.destination}: no matching disruption found.`;
 feat/20-station-access-advisories
  return { verdict, stationAccessAdvisories, estimatedDelay: impacted ? '+25m' : '0 mins', matchedCount: matchedAlerts.length, filteredCount: filteredAlerts.length, explanation: impacted ? `${matchedAlerts.length} advisory matches the route and departure window.` : 'No advisory matches this route and departure window.', alternativeAction: impacted ? 'Consider Fast Local or a BEST alternative.' : 'Proceed as planned.', matchedAlerts, filteredAlerts, schedules, mapAlerts: matchedAlerts.map(a => ({ from: a.affectedSegment.from, to: a.affectedSegment.to, corridor: a.corridor, severity: a.severity })), timeShifts, reroutes: rerouteOptions, statusPingMessage: { casual: ping, formal: ping }, engineMode: 'Backend API' };

  return { verdict, estimatedDelay: impacted ? '+25m' : '0 mins', matchedCount: matchedAlerts.length, filteredCount: filteredAlerts.length, explanation: impacted ? `${matchedAlerts.length} advisory matches the route and departure window.` : 'No advisory matches this route and departure window.', alternativeAction: impacted ? 'Consider Fast Local or a BEST alternative.' : 'Proceed as planned.', matchedAlerts, filteredAlerts, schedules, mapAlerts: matchedAlerts.map(a => ({ from: a.affectedSegment.from, to: a.affectedSegment.to, corridor: a.corridor, severity: a.severity })), timeShifts, reroutes: rerouteOptions, feederRoutes, statusPingMessage: { casual: ping, formal: ping }, engineMode: 'Backend API' };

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
  const matchedAlerts = uniqueIncidents<AnalysisResult['matchedAlerts'][number]>(data.matched_alerts);
  return { ...data, matchedAlerts, matchedCount: matchedAlerts.length, filteredAlerts: data.filtered_noise, timeShifts: data.time_shift_options, reroutes: data.reroute_options, statusPingMessage: { casual: data.status_ping?.casual ?? data.status_ping, formal: data.status_ping?.formal ?? data.status_ping }, mapAlerts: data.map_alerts ?? [], engineMode: 'Backend API' };
}
export const analyzeCommute = analyzeCommuteClient;
export async function testBackendConnection(baseUrl: string) { try { return (await fetch(`${baseUrl.replace(/\/+$/, '')}/api/health`)).ok; } catch { return false; } }

export interface ShareSummaryInput {
  origin: string;
  destination: string;
  departureTime: string;
  recommendedWindow: { label: string; departureTime: string };
  disruptionReason?: string;
}

export function formatWhatsAppSummary(input: ShareSummaryInput): string {
  const reason = (input.disruptionReason || 'No relevant disruption found for this trip.')
    .replace(/\s+/g, ' ').trim().slice(0, 180);
  return [
    `🚆 Commute alert: ${input.origin} → ${input.destination}`,
    `🕒 Selected departure: ${input.departureTime}`,
    `✅ Recommended window: ${input.recommendedWindow.label} (${input.recommendedWindow.departureTime})`,
    `⚠️ Disruption: ${reason}`,
  ].join('\n');
}

const escapeIcsText = (value: string) => value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
const foldIcsLine = (line: string) => {
  const encoder = new TextEncoder();
  const folded: string[] = [];
  let current = '', bytes = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (bytes + size > 75) { folded.push(current); current = ` ${character}`; bytes = size + 1; }
    else { current += character; bytes += size; }
  }
  folded.push(current);
  return folded.join('\r\n');
};
const IST_OFFSET_MS = 330 * 60_000;
const icsLocalDateTime = (date: Date) => new Date(date.getTime() + IST_OFFSET_MS).toISOString().replace(/[-:]/g, '').slice(0, 15);

/** Creates a calendar event at the selected recommended departure time. */
export function createDepartureReminderIcs(input: ShareSummaryInput & { eventDate: Date }): string {
  const minutes = parseClock(input.recommendedWindow.departureTime);
  if (minutes === null) throw new Error('Recommended departure must use a valid 12-hour or 24-hour clock');
  const local = new Date(input.eventDate.getTime() + IST_OFFSET_MS);
  const start = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 0, minutes) - IST_OFFSET_MS);
  if (start.getTime() <= input.eventDate.getTime()) start.setUTCDate(start.getUTCDate() + 1);
  const end = new Date(start.getTime() + 15 * 60_000);
  const stamp = input.eventDate.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const uid = `${start.getTime()}-${encodeURIComponent(`${input.origin}-${input.destination}`)}@mumbai-commute.local`;
  const description = [
    `Recommended window: ${input.recommendedWindow.label} (${input.recommendedWindow.departureTime})`,
    `Selected departure: ${input.departureTime}`,
    `Disruption: ${input.disruptionReason || 'No relevant disruption found for this trip.'}`,
  ].join('\n');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mumbai Commute Disruption//Departure Reminder//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VTIMEZONE', 'TZID:Asia/Kolkata', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0530', 'TZOFFSETTO:+0530', 'TZNAME:IST', 'END:STANDARD', 'END:VTIMEZONE',
    'BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${stamp}`, `DTSTART;TZID=Asia/Kolkata:${icsLocalDateTime(start)}`, `DTEND;TZID=Asia/Kolkata:${icsLocalDateTime(end)}`,
    `SUMMARY:${escapeIcsText(`Depart: ${input.origin} to ${input.destination}`)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', 'DESCRIPTION:Time to leave for your commute', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map(foldIcsLine).join('\r\n');
}
