import type { ScheduleRow } from '../types/commute';
import { FAST_STOPS, RAIL_CORRIDOR_STATIONS } from '../data/mumbaiTransitData';
import { analyzeTripTransfers } from '../engine/multiLegAnalyzer';

const normalizeStation = (name: string) =>
  name.trim().replace(/\s+/g, ' ').toLowerCase();

const findStationIndex = (stations: readonly string[], station: string) =>
  stations.findIndex((candidate) => normalizeStation(candidate) === station);

/**
 * Counts stations strictly between origin and destination for a Step 2 candidate.
 * Returns null when the corridor or endpoints cannot be resolved from available data.
 */
export function countIntermediateStops(
  schedule: ScheduleRow,
  origin: string,
  destination: string,
): number | null {
  const from = normalizeStation(origin);
  const to = normalizeStation(destination);
  if (!from || !to || from === to) return null;

  const stopList = schedule.stopByStop?.map((stop) => stop.station);
  if (stopList && stopList.length >= 2) {
    const fromIndex = stopList.findIndex((station) => normalizeStation(station) === from);
    const toIndex = stopList.findIndex((station) => normalizeStation(station) === to);
    if (fromIndex >= 0 && toIndex >= 0 && fromIndex !== toIndex) {
      // Fallback train cards only list endpoints; use topology for their intermediate stops.
      if (schedule.mode === 'BEST' || stopList.length > 2) {
        return Math.abs(toIndex - fromIndex) - 1;
      }
    }
  }

  if (schedule.mode !== 'Train') return null;

  const routeName = schedule.lineOrRoute.toLowerCase();
  const isFast = schedule.trainType
    ? schedule.trainType === 'Fast'
    : /\bfast\b/.test(routeName) && !/semi-fast/.test(routeName);

  const plan = analyzeTripTransfers({
    origin,
    destination,
    routePath: schedule.routePath,
  });

  const intermediate = new Set<string>();
  for (const leg of plan.legs) {
    const stations = RAIL_CORRIDOR_STATIONS[leg.corridor];
    if (!stations) return null;

    const fromIndex = findStationIndex(stations, normalizeStation(leg.origin));
    const toIndex = findStationIndex(stations, normalizeStation(leg.destination));
    if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return null;

    const start = Math.min(fromIndex, toIndex);
    const end = Math.max(fromIndex, toIndex);
    const interior = stations.slice(start + 1, end);
    const stops =
      isFast && (leg.corridor === 'Central' || leg.corridor === 'Western')
        ? interior.filter((station) => FAST_STOPS.has(station))
        : interior;
    for (const station of stops) intermediate.add(normalizeStation(station));
  }

  // Transfer hubs are intermediate stations too; leg interiors exclude them.
  for (const leg of plan.legs.slice(1)) {
    intermediate.add(normalizeStation(leg.origin));
  }

  return intermediate.size;
}
