import { CORRIDOR_STATIONS } from '../data/mumbaiTransitData';

const KEY = 'aura.frequent-stations.v1';
const POPULAR_STATIONS = ['CSMT', 'Dadar', 'Andheri', 'Thane'];
export const STATION_OPTIONS = [...new Set([
  ...Object.values(CORRIDOR_STATIONS).flat(),
  'BKC',
  'Lokmanya Tilak Terminus',
])];
type Counts = Record<string, number>;
type StationStorage = Pick<Storage, 'getItem' | 'setItem'>;

function storageOrNull(): StationStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function loadStationCounts(storage = storageOrNull()): Counts {
  try {
    const value = JSON.parse(storage?.getItem(KEY) ?? '{}') as unknown;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const source = value as Record<string, unknown>;
    return Object.fromEntries(
      STATION_OPTIONS.flatMap((station) => {
        const count = source[station];
        return typeof count === 'number' && Number.isSafeInteger(count) && count > 0
          ? [[station, count]] : [];
      }),
    );
  } catch {
    return {};
  }
}

export function addStationAnalysis(
  counts: Counts, stations: readonly string[], storage = storageOrNull(),
): Counts {
  const next = { ...counts };
  for (const station of new Set(stations)) {
    if (STATION_OPTIONS.includes(station)) {
      next[station] = Math.min((next[station] ?? 0) + 1, Number.MAX_SAFE_INTEGER);
    }
  }
  try {
    storage?.setItem(KEY, JSON.stringify(next));
  } catch {
    // A blocked or full store only affects persistence, never route analysis.
  }
  return next;
}

export function frequentStations(counts: Counts): string[] {
  const selected = STATION_OPTIONS.filter((station) => counts[station] > 0)
    .sort((a, b) => counts[b] - counts[a] || a.localeCompare(b));
  return [...new Set([...selected, ...POPULAR_STATIONS])].slice(0, 4);
}
