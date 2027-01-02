import type { AnalysisResult, AnalyzeApiError, ScheduleRow, CommuteModeFilter, SeverityType, CorridorType, StationAccessAdvisory, BestBusRoute, FeederAssessment, FeederLeg, TrackType, DirectionType, WeatherMode } from '../types/commute';
import { splitAdvisories } from '../utils/advisoryTimeline';
import { formatCount } from '../utils/formatCount';
import { formatFeederLegLine } from '../engine/feederLeg';
import { inferTripRoutePath } from '../engine/multiLegAnalyzer';
import { getStepFreeAccessGuidance } from '../data/stepFreeAccess';
import { assessWaterloggingRisk, monsoonDelayMins, normalizeWeatherMode, type WaterloggingAssessment } from './waterloggingRisk';
import type { WaterloggingHotspot } from '../data/waterloggingHotspots';
import { BEST_BUS_ROUTES, CORRIDOR_STATIONS, SUNDAY_MEGA_BLOCK_PACK, WEEKDAY_PEAK_PACK } from '../data/mumbaiTransitData';

import { uniqueIncidents } from '../utils/advisories.js';
import { STATION_NAMES } from '../data/stationNames';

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
export const formatClock = (minutes: number) => {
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
// Longest names first, so a short station name never replaces part of a longer one.
const DEVANAGARI_STATIONS = Object.entries(STATION_NAMES)
  .flatMap(([english, names]) => [names.mr, names.hi, ...(names.aliases ?? [])]
    .filter(name => /[\u0900-\u097F]/.test(name))
    .map(name => [name.normalize('NFC'), english] as const))
  .sort((a, b) => b[0].length - a[0].length);

const DAY_PERIODS = 'सकाळी|सुबह|दुपारी|दोपहर|संध्याकाळी|सायंकाळी|शाम|रात्री|रात';

/** Rewrites Marathi/Hindi stations, digits, times and ranges into the forms the parser reads. */
export function normalizeMultilingual(raw: string): string {
  let text = raw.normalize('NFC');
  if (!/[\u0900-\u097F]/.test(text)) return text;
  text = text.replace(/[०-९]/g, digit => String(digit.charCodeAt(0) - 0x966));
  for (const [local, english] of DEVANAGARI_STATIONS) text = text.split(local).join(english);

  // "दुपारी ३.००" -> "03:00 PM"
  text = text.replace(new RegExp(`(${DAY_PERIODS})\\s*(\\d{1,2})(?:[:.](\\d{2}))?(?!\\d)(?:\\s*(?:वाजता|बजे))?`, 'g'), (_m, period: string, h: string, m?: string) => {
    const hour = Number(h);
    const pm = /रात/.test(period) ? hour >= 6 && hour < 12 : !/सकाळी|सुबह/.test(period);
    return `${h.padStart(2, '0')}:${m ?? '00'} ${pm ? 'PM' : 'AM'}`;
  });
  // "11.00" or "3:00" without a day period -> "11:00" / "03:00" (dates such as 01.01.2027 are left alone)
  text = text.replace(/(?<![\d.:])([01]?\d|2[0-3])[.:]([0-5]\d)(?![.:]?\d)/g, (_m, h: string, m: string) => `${h.padStart(2, '0')}:${m}`);
  // "Matunga ते Mulund दरम्यान" / "Matunga से Mulund के बीच" -> "between Matunga and Mulund"
  text = text.replace(/([A-Z][A-Za-z ]*?)\s*(?:ते|से)\s+([A-Z][A-Za-z ]*?)\s*(?:स्थानकां?(?:च्या)?\s*|स्टेशनों\s*)?(?:दरम्यान|के\s+बीच|मधील)/g, 'between $1 and $2 during ');
  return text;
}

export const inferCorridor = (raw: string): CorridorType => {
  const t = normalizeMultilingual(raw).toLowerCase();
  if (/\bbest\b|\bbus\b|route\s*(398|496|311|a-422)|बेस्ट\s*(?:बस|मार्ग)/i.test(t)) return 'BEST';
  if (/western|churchgate|borivali|goregaon|पश्चिम\s*(?:रेल|मार्ग|लाईन|लाइन)/.test(t)) return 'Western';
  if (/ट्रान्स[\s-]*हार्बर|ट्रांस[\s-]*हार्बर/.test(t)) return 'Trans-Harbour';
  if (/harbour|mankhurd|vashi|panvel|हार्बर/.test(t)) return 'Harbour';

  if (/trans.harbour|airoli/.test(t)) return 'Trans-Harbour';
  return 'Central';
};
const inferSeverity = (text: string): SeverityType => {
  const t = text.normalize('NFC').toLowerCase();
  if (/block|ब्लॉक/.test(t)) return 'Block';
  if (/cancel|suspend|रद्द|निरस्त/.test(t)) return 'Cancellation';
  if (/divert|rerout|वळव|डायवर्ट|मार्ग\s*(?:बदल|परिवर्तन)/.test(t)) return 'Diversion';
  if (/delay|slow|snag|bunch|waterlog|जलभराव|जलजमाव|पानी\s*(?:भर|जम)|पाणी\s*(?:साच|तुंब)|उशिर|उशीर|विलंब|विलम्ब|देरी/.test(t)) return 'Delay';
  return 'Maintenance';
};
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

const ADVISORY_DELAY_MINS = 25;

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

/** Layers the static hotspot estimate on top of the advisory-based result. */
function applyMonsoonRisk(result: AnalysisResult, request: AnalyzeInput, dep: number, impacted: boolean, risk: WaterloggingAssessment, weatherMode: WeatherMode): AnalysisResult {
  if (!risk.hotspots.length) {
    return { ...result, monsoon: { ...risk, addedDelayMins: 0, weatherMode }, explanation: `${result.explanation} Rain Mode: no mapped waterlogging hotspot applies to this trip.` };
  }
  const advisoryDelay = impacted ? ADVISORY_DELAY_MINS : 0;
  const hotspotDelay = monsoonDelayMins(0, risk.multiplier, weatherMode);
  const selectedDelay = monsoonDelayMins(advisoryDelay, risk.multiplier, weatherMode);
  // Leave early enough to absorb the hotspot delay, on top of the usual 20-minute shift.
  const earlierBy = 20 + Math.ceil(hotspotDelay / 5) * 5;

  const timeShifts = result.timeShifts.map((shift, i) => {
    const offsetMinutes = i === 0 ? -earlierBy : shift.offsetMinutes;
    const delayMins = i === 1 ? selectedDelay : hotspotDelay;
    return {
      ...shift,
      label: i === 0 ? `Leave ${earlierBy} mins earlier` : shift.label,
      offsetMinutes,
      departureTime: formatClock(dep + offsetMinutes),
      arrivalTime: formatClock(dep + offsetMinutes + 50 + delayMins),
      delayMins,
      status: shift.status === 'Hits Block' ? shift.status : 'Minor Impact' as const,
      isBestWindow: i === 0,
    };
  });

  // Only rail legs that pass a track hotspot run slower; road-access flooding does not change train running time.
  const railExtra = risk.affectsRail ? selectedDelay - advisoryDelay : 0;
  const names = risk.hotspots.map(h => h.name).join(', ');
  const modeLabel = weatherMode === 'light_rain' ? 'Light Rain' : 'Heavy Rain / Waterlogging';
  const note = `Estimated waterlogging risk (${modeLabel}) near ${names} (${risk.multiplier}x). Static hotspot data, not a live flood report.`;
  const departure = timeShifts[0].departureTime;
  const ping = `Commute ${request.origin} to ${request.destination}: ${note} Suggested departure ${departure}.`;

  const reroutes = result.reroutes
    .map(option => option.type === 'Train' && railExtra > 0
      ? {
        ...option,
        travelTimeMins: option.travelTimeMins + railExtra,
        delayMins: option.delayMins + railExtra,
        disruptionExposure: 'Medium' as const,
        tradeOff: `${option.tradeOff} (+${railExtra}m monsoon delay)`,
      }
      : option)
    .sort((a, b) => a.travelTimeMins - b.travelTimeMins);

  return {
    ...result,
    monsoon: { ...risk, addedDelayMins: selectedDelay - advisoryDelay, weatherMode },
    verdict: impacted ? result.verdict : 'MINOR DELAY',
    estimatedDelay: `+${selectedDelay}m`,
    explanation: `${result.explanation} ${note}`,
    alternativeAction: `${result.alternativeAction} Rain Mode: leave at ${departure}.`,
    timeShifts,
    schedules: result.schedules.map(row => row.mode === 'Train' && railExtra > 0 && row.status !== 'Cancelled'
      ? { ...row, status: 'Delayed', adjustedDurationMins: row.adjustedDurationMins + railExtra, statusNote: 'Estimated monsoon waterlogging delay' }
      : row),
    reroutes,
    statusPingMessage: { casual: ping, formal: ping },
  };
}

const parseAdvisoryDirection = (text: string): DirectionType => {
  const t = text.toLowerCase();
  if (/\bup\b|towards\s+(?:csmt|churchgate)/i.test(t)) return 'UP';
  if (/\bdown\b|\bdn\b|towards\s+(?:kalyan|virar|panvel|thane|borivali)/i.test(t)) return 'DOWN';
  return 'BOTH';
};

const parseAdvisoryTrackType = (text: string): TrackType => {
  const hasFast = /\bfast\b/i.test(text);
  const hasSlow = /\bslow\b/i.test(text);
  if (hasFast && !hasSlow) return 'FAST';
  if (hasSlow && !hasFast) return 'SLOW';
  return 'ALL';
};

export function inferTripDirection(origin: string, destination: string, corridor: CorridorType): DirectionType {
  const origIdx = stationIndex(origin, corridor);
  const destIdx = stationIndex(destination, corridor);
  if (origIdx < 0 || destIdx < 0 || origIdx === destIdx) return 'BOTH';
  return destIdx < origIdx ? 'UP' : 'DOWN';
}

export interface AnalyzeInput { origin: string; destination: string; departure_time: string; buffer_minutes?: number; mode?: CommuteModeFilter; trackPreference?: TrackType; advisories_text?: string; tone?: 'casual' | 'formal'; rain_mode?: boolean; weather_mode?: WeatherMode; hotspots?: WaterloggingHotspot[]; }
export function analyzeCommuteLocal(request: AnalyzeInput): AnalysisResult {
  if (request.origin.trim().toLowerCase() === request.destination.trim().toLowerCase()) {
    throw new Error('origin and destination must be different');
  }
  const dep = parseClock(request.departure_time);
  if (dep === null) throw new Error('departure_time must use a valid 12-hour or 24-hour clock');
  const buffer = request.buffer_minutes ?? 30;
  if (!Number.isInteger(buffer) || buffer < 0 || buffer > 240) throw new Error('buffer_minutes must be an integer from 0 to 240');
  const mode = request.mode ?? 'All';
  // Only a missing field loads the sample pack. Empty text means the user has no advisories.
  const raw = request.advisories_text ?? SUNDAY_MEGA_BLOCK_PACK;
  const trackPref = request.trackPreference ?? 'ALL';
  const chunks = splitAdvisories(raw);
  const relevant: AnalysisResult['matchedAlerts'] = [];
  const filteredAlerts: AnalysisResult['filteredAlerts'] = [];
  const originCorridors = stationCorridors.get(request.origin.toLowerCase()) ?? [];
  const destinationCorridors = stationCorridors.get(request.destination.toLowerCase()) ?? [];
  const sharedCorridors = originCorridors.filter(c => destinationCorridors.includes(c));
  const routeCorridors = new Set(sharedCorridors.length ? sharedCorridors : [...originCorridors, ...destinationCorridors]);
  for (const [i, text] of chunks.entries()) {
    const parsed = normalizeMultilingual(text);
    const corridor = inferCorridor(parsed), window = extractWindow(parsed), segment = segmentFor(parsed);
    const direction = parseAdvisoryDirection(parsed);
    const trackType = parseAdvisoryTrackType(parsed);
    const item = { id: `adv-${i + 1}`, rawText: text, corridor, severity: inferSeverity(text), trackType, direction, affectedSegment: segment ?? { from: '', to: '' }, timeWindow: { start: window?.start ?? '', end: window?.end ?? '', isSpecified: Boolean(window) }, summary: text.slice(0, 120) };
    let reason: string | null = null;
    if (window) {
      const a = normalizeTimeInput(window.start), b = normalizeTimeInput(window.end);
      if (a === null || b === null) reason = 'Invalid Time Window';
      else if (!overlapsTravelWindow(dep, buffer, a, b)) reason = 'Outside Travel Window';
    }
    if (!reason && mode === 'Train' && corridor === 'BEST' || !reason && mode === 'BEST' && corridor !== 'BEST') reason = 'Different Corridor';
    if (!reason && corridor !== 'BEST' && routeCorridors.size && !routeCorridors.has(corridor)) reason = 'Different Corridor';
    if (!reason && corridor !== 'BEST' && direction !== 'BOTH') {
      const tripDir = inferTripDirection(request.origin, request.destination, corridor);
      if (tripDir !== 'BOTH' && tripDir !== direction) reason = 'Reverse Direction';
    }
    if (!reason && trackPref !== 'ALL' && trackType !== 'ALL' && trackType !== trackPref) {
      reason = 'Other Track';
    }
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
  const weatherMode = normalizeWeatherMode(request.weather_mode, request.rain_mode);
  const risk = weatherMode !== 'normal'
    ? assessWaterloggingRisk(request.origin, request.destination, mode, request.hotspots, weatherMode)
    : null;
  const timeShifts = [-20, 0, 20, 45].map((offset, i) => ({ label: ['Leave 20 mins earlier', 'Leave at selected time', 'Leave 20 mins later', 'Leave 45 mins later'][i], offsetMinutes: offset, departureTime: formatClock(dep + offset), arrivalTime: formatClock(dep + offset + 50 + (impacted && i === 1 ? ADVISORY_DELAY_MINS : 0)), delayMins: impacted && i === 1 ? ADVISORY_DELAY_MINS : 0, status: impacted && i === 1 ? 'Hits Block' as const : 'Avoids Block' as const, isBestWindow: false }));
  const best = timeShifts.find(o => o.status === 'Avoids Block') ?? timeShifts[0]; best.isBestWindow = true;
  const schedules: ScheduleRow[] = [];
  const routePath = inferTripRoutePath(request.origin, request.destination) ?? undefined;
  const GENERATED_TRAIN_TAGS: ScheduleRow['metadataTags'][] = [
    ['15-Car'],
    ['12-Car', 'Ladies Special'],
    ['12-Car', 'AC Local'],
    ['15-Car'],
  ];
  if (mode !== 'BEST') for (let i = 0; i < 4; i++) {
    const time = formatClock(dep + (i - 1) * 15), blocked = impacted && i === 2;
    schedules.push({ id: `train-${request.origin}-${request.destination}-${i}`, mode: 'Train', lineOrRoute: `${i % 2 ? 'Slow' : 'Fast'} Local · ${i + 1}`, routePath, trainType: i % 2 ? 'Slow' : 'Fast', metadataTags: GENERATED_TRAIN_TAGS[i], scheduledDeparture: time, adjustedDeparture: time, durationMins: 45, adjustedDurationMins: blocked ? 70 : 45, status: blocked ? 'Cancelled' : 'Available', statusNote: blocked ? 'Affected by matched advisory' : 'Scheduled service', platformOrFrequency: `Platform ${(i % 3) + 1}` });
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
    ? {
      name: `BEST bus ${recommendedFeeder.routeNo}`, type: 'BEST' as const, travelTimeMins: 55 + feederBuffer, delayMins: feederBuffer, peakBufferMins: feederBuffer, disruptionExposure: recommendedFeeder.status === 'DIVERTED' ? 'Medium' as const : 'None' as const, feederRouteNo: recommendedFeeder.routeNo, feederServiceType: recommendedFeeder.serviceType, feederStatus: recommendedFeeder.status,
      tradeOff: recommendedFeeder.status === 'DIVERTED' ? `Route ${recommendedFeeder.routeNo} is diverted: ${recommendedFeeder.note}` : feederBuffer > 0 ? `Avoids railway disruptions; includes +${feederBuffer}m peak-hour road congestion buffer.` : 'Avoids railway disruptions; road traffic may vary.'
    }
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
  const stepFreeAccess = getStepFreeAccessGuidance(
    request.origin,
    request.destination,
  );
  const fastBlocked = matchedAlerts.some(a => a.trackType === 'FAST');
  const verdict = impacted ? 'REROUTE NEEDED' as const : 'NO IMPACT' as const;
  const ping = impacted ? `Commute ${request.origin} to ${request.destination}: disruption detected. Consider a reroute.` : `Commute ${request.origin} to ${request.destination}: no matching disruption found.`;
  const result: AnalysisResult = { verdict, stationAccessAdvisories, stepFreeAccess, estimatedDelay: impacted ? `+${ADVISORY_DELAY_MINS}m` : '0 mins', matchedCount: matchedAlerts.length, duplicatesMerged: relevant.length - matchedAlerts.length, filteredCount: filteredAlerts.length, explanation: impacted ? `${formatCount(matchedAlerts.length, 'advisory matches', 'advisories match')} the route and departure window.` : 'No advisory matches this route and departure window.', alternativeAction: impacted ? (fastBlocked ? 'Fast track blocked — divert to Slow line or BEST alternative.' : 'Consider Fast Local or a BEST alternative.') : 'Proceed as planned.', matchedAlerts, filteredAlerts, schedules, mapAlerts: matchedAlerts.map(a => ({ from: a.affectedSegment.from, to: a.affectedSegment.to, corridor: a.corridor, severity: a.severity })), timeShifts, reroutes: rerouteOptions, feederRoutes, statusPingMessage: { casual: ping, formal: ping }, engineMode: 'Backend API' };
  return risk ? applyMonsoonRisk(result, request, dep, impacted, risk, weatherMode) : result;
}

function extractSafeErrorDetail(bodyText?: string): string | null {
  if (!bodyText) return null;
  try {
    const parsed = JSON.parse(bodyText);
    if (!parsed || typeof parsed !== 'object') return null;
    const raw = typeof (parsed as Record<string, unknown>).error === 'string'
      ? (parsed as Record<string, unknown>).error as string
      : typeof (parsed as Record<string, unknown>).message === 'string'
        ? (parsed as Record<string, unknown>).message as string
        : '';
    const detail = raw.trim();
    if (!detail || detail.length > 160 || detail.startsWith('{') || detail.startsWith('[')) return null;
    return detail;
  } catch {
    return null;
  }
}

export function mapAnalyzeHttpError(status: number, bodyText?: string): AnalyzeApiError {
  if (status === 400) {
    const detail = extractSafeErrorDetail(bodyText);
    return {
      status,
      kind: 'validation',
      message: detail ?? 'Invalid commute input — check your stations, time, and advisories, then try again.',
      retryable: false,
    };
  }
  if (status === 429) {
    return {
      status,
      kind: 'rate-limit',
      message: 'Too many requests — please wait a moment and retry.',
      retryable: true,
    };
  }
  if (status === 503) {
    return {
      status,
      kind: 'server',
      message: 'Analysis service is temporarily unavailable — showing local results.',
      retryable: true,
    };
  }
  if (status >= 500) {
    return {
      status,
      kind: 'server',
      message: 'Server error while analyzing commute — showing local results.',
      retryable: true,
    };
  }
  return {
    status,
    kind: 'server',
    message: `Analysis service returned an unexpected error (HTTP ${status}) — showing local results.`,
    retryable: true,
  };
}

function isValidAnalyzePayload(data: unknown): data is Record<string, any> {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const record = data as Record<string, unknown>;
  return (
    Array.isArray(record.matched_alerts) &&
    Array.isArray(record.filtered_noise) &&
    Array.isArray(record.time_shift_options) &&
    Array.isArray(record.reroute_options)
  );
}

export async function analyzeCommuteClient(input: { origin: string; destination: string; travelTime: string; bufferMinutes: number; modeFilter: CommuteModeFilter; advisoriesText: string; tone: 'casual' | 'formal'; useBackend: boolean; backendBaseUrl: string; signal?: AbortSignal; rainMode?: boolean; weatherMode?: WeatherMode }): Promise<AnalysisResult> {
  const weatherMode = normalizeWeatherMode(input.weatherMode, input.rainMode);
  const payload = { origin: input.origin, destination: input.destination, departure_time: input.travelTime, buffer_minutes: input.bufferMinutes, mode: input.modeFilter, advisories_text: input.advisoriesText, tone: input.tone, rain_mode: weatherMode !== 'normal', weather_mode: weatherMode };
  let apiError: AnalyzeApiError | undefined;
  if (input.useBackend) try {
    const response = await fetch(`${input.backendBaseUrl.replace(/\/+$/, '')}/api/analyze`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: input.signal });
    input.signal?.throwIfAborted();
    if (!response.ok) {
      const bodyText = await response.text().catch(() => '');
      input.signal?.throwIfAborted();
      apiError = mapAnalyzeHttpError(response.status, bodyText);
      console.warn('Backend unavailable; using local analyzer.', apiError.message);
      return { ...analyzeCommuteLocal({ ...payload }), engineMode: 'fallback', apiError };
    }
    const rawText = await response.text();
    input.signal?.throwIfAborted();
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      apiError = {
        status: response.status,
        kind: 'malformed',
        message: 'Received an unexpected response from the analysis service — showing local results.',
        retryable: true,
      };
      console.warn('Backend unavailable; using local analyzer.', apiError.message);
      return { ...analyzeCommuteLocal({ ...payload }), engineMode: 'fallback', apiError };
    }
    if (!isValidAnalyzePayload(parsed)) {
      apiError = {
        status: response.status,
        kind: 'malformed',
        message: 'Received an unexpected response from the analysis service — showing local results.',
        retryable: true,
      };
      console.warn('Backend unavailable; using local analyzer.', apiError.message);
      return { ...analyzeCommuteLocal({ ...payload }), engineMode: 'fallback', apiError };
    }
    const result = normalizeApiResult(parsed);
    if (payload.rain_mode && !result.monsoon) {
      console.warn('Backend unavailable; using local analyzer.', 'API does not support Monsoon / Rain Mode');
      return { ...analyzeCommuteLocal({ ...payload }), engineMode: 'fallback' };
    }
    return result;
  } catch (error) {
    if (input.signal?.aborted) throw error;
    apiError = {
      status: null,
      kind: 'network',
      message: 'Unable to reach the analysis service — showing local results.',
      retryable: true,
    };
    console.warn('Backend unavailable; using local analyzer.', error);
  }
  return { ...analyzeCommuteLocal({ ...payload }), engineMode: input.useBackend ? 'fallback' : 'Client Preview', ...(apiError ? { apiError } : {}) };
}
function normalizeApiResult(data: any): AnalysisResult {
  const matchedAlerts = uniqueIncidents<AnalysisResult['matchedAlerts'][number]>(data.matched_alerts);
  return { ...data, stepFreeAccess: data.step_free_access ?? data.stepFreeAccess, matchedAlerts, matchedCount: matchedAlerts.length, duplicatesMerged: (data.duplicatesMerged ?? 0) + data.matched_alerts.length - matchedAlerts.length, filteredAlerts: data.filtered_noise, timeShifts: data.time_shift_options, reroutes: data.reroute_options, statusPingMessage: { casual: data.status_ping?.casual ?? data.status_ping, formal: data.status_ping?.formal ?? data.status_ping }, mapAlerts: data.map_alerts ?? [], engineMode: 'Backend API' };
}
export const analyzeCommute = analyzeCommuteClient;
export async function testBackendConnection(baseUrl: string) { try { return (await fetch(`${baseUrl.replace(/\/+$/, '')}/api/health`)).ok; } catch { return false; } }

export interface ShareSummaryInput {
  origin: string;
  destination: string;
  departureTime: string;
  recommendedWindow: { label: string; departureTime: string; arrivalTime?: string };
  disruptionReason?: string;
  /** Optional last-mile BEST feeder leg to include in summary and .ics export. */
  feederLeg?: FeederLeg | null;
  /** Set true when `recommendedWindow.arrivalTime` already includes `feederLeg.totalMinutes`. */
  feederIncludedInArrival?: boolean;
}

export function formatWhatsAppSummary(input: ShareSummaryInput): string {
  const text = (input.disruptionReason || 'No relevant disruption found for this trip.')
    .replace(/\s+/g, ' ').trim();
  const characters = Array.from(text);
  const reason = characters.length > 180 ? `${characters.slice(0, 179).join('').trimEnd()}…` : text;
  const lines = [
    `🚆 Commute alert: ${input.origin} → ${input.destination}`,
    `🕒 Selected departure: ${input.departureTime}`,
    `✅ Recommended window: ${input.recommendedWindow.label} (${input.recommendedWindow.departureTime})`,
    `⚠️ Disruption: ${reason}`,
  ];
  if (input.feederLeg) {
    lines.push(`🚌 ${formatFeederLegLine(input.feederLeg)}`);
    if (input.recommendedWindow.arrivalTime) {
      lines.push(`🏁 Total ETA: ${input.recommendedWindow.arrivalTime}`);
    }
  }
  return lines.join('\n');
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
  let durationMinutes = 15;
  if (input.recommendedWindow.arrivalTime !== undefined && input.recommendedWindow.arrivalTime.trim() !== '') {
    const endMinutes = parseClock(input.recommendedWindow.arrivalTime);
    if (endMinutes === null) throw new Error('Recommended arrival must use a valid 12-hour or 24-hour clock');
    if (endMinutes > minutes) durationMinutes = endMinutes - minutes;
    else if (endMinutes < minutes) durationMinutes = 1440 - minutes + endMinutes;
  }
  if (input.feederLeg && !input.feederIncludedInArrival) {
    durationMinutes += Math.max(0, Math.round(input.feederLeg.totalMinutes));
  }
  const local = new Date(input.eventDate.getTime() + IST_OFFSET_MS);
  const start = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 0, minutes) - IST_OFFSET_MS);
  if (start.getTime() <= input.eventDate.getTime()) start.setUTCDate(start.getUTCDate() + 1);
  const end = new Date(start.getTime() + durationMinutes * 60_000);
  const stamp = input.eventDate.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const uid = `${start.getTime()}-${encodeURIComponent(`${input.origin}-${input.destination}`)}@mumbai-commute.local`;
  const descriptionLines = [
    `Recommended window: ${input.recommendedWindow.label} (${input.recommendedWindow.departureTime})`,
    `Selected departure: ${input.departureTime}`,
    `Disruption: ${input.disruptionReason || 'No relevant disruption found for this trip.'}`,
  ];
  if (input.feederLeg) {
    descriptionLines.push(formatFeederLegLine(input.feederLeg));
  }
  const description = descriptionLines.join('\n');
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