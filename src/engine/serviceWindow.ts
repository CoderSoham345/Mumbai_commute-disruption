/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { CORRIDOR_LINES, CORRIDOR_STATIONS } from '../data/mumbaiTransitData';
import type { ScheduleRow } from '../types/commute';
import type { RailCorridor } from './interchangeGraph';
import { splitCrossCorridorTrip, type MultiLegPlan } from './multiLegAnalyzer';

// Planning estimates only. Use the original slider's morning bound and
// midnight caution interval until station-specific timetables are available.
export const FIRST = 5 * 60;
export const CAUTION = 23 * 60 + 45;
export const LAST = 30;
const DAY = 1440;

const lines = CORRIDOR_LINES.filter((line): line is typeof line & { name: RailCorridor } =>
  ['Central', 'Western', 'Harbour', 'Trans-Harbour'].includes(line.name)
).map(({ name, nodes }) => ({ name, stations: CORRIDOR_STATIONS[`${name} Line`] ?? nodes }));

function railPlan(origin: string, destination: string) {
  let best: MultiLegPlan | undefined;
  for (const from of lines.filter(line => line.stations.includes(origin))) {
    for (const to of lines.filter(line => line.stations.includes(destination))) {
      const plan = splitCrossCorridorTrip({
        origin, destination, fromCorridor: from.name, toCorridor: to.name,
      });
      // Shared stations can have a direct ride instead of a needless transfer.
      if (!best || plan.transfers.length < best.transfers.length) best = plan;
    }
  }
  return best;
}

type Ride = Pick<ScheduleRow, 'mode' | 'adjustedDurationMins' | 'stopByStop'>;

export function serviceWindow(origin: string, destination: string, departure: number, ride: Ride) {
  if (ride.mode !== 'Train' || origin === destination || !Number.isFinite(departure)) return [];
  const plan = railPlan(origin, destination);
  if (!plan) return [];

  // Prefer actual stop offsets. The simulator normally only supplies a total
  // ride duration, so apportion it by station intervals, excluding walks.
  const distances = plan.legs.map(leg => {
    const stations = lines.find(line => line.name === leg.corridor)!.stations;
    return Math.abs(stations.indexOf(leg.destination) - stations.indexOf(leg.origin));
  });
  const total = distances.reduce((sum, n) => sum + n, 0);
  let travelled = 0;
  let walking = 0;
  return plan.legs.flatMap((leg, index) => {
    const buffer = plan.transfers[index - 1]?.transferBufferMins ?? 0;
    travelled += distances[index - 1] ?? 0;
    const offset = index === 0 ? 0 : ride.stopByStop?.find(stop => stop.station === leg.origin)?.timeOffsetMins;
    const arrival = departure + (offset ?? Math.round(ride.adjustedDurationMins * travelled / total)) + walking;
    walking += buffer;
    const ready = arrival + buffer;
    const clock = ready % DAY;
    if (clock >= FIRST && clock < CAUTION) return [];
    return [{
      station: leg.origin, corridor: leg.corridor, arrival, buffer, ready,
      outside: clock > LAST && clock < FIRST,
    }];
  });
}
