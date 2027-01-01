/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CORRIDOR_LINES, CORRIDOR_STATIONS } from '../data/mumbaiTransitData';
import { normalizeTimeInput } from '../services/commuteAnalyzer';
import { estimateCrowdComfort } from './crowdComfort';
import type { MapSegmentAlert, ScheduleRow, StationNode } from '../types/commute';

const MINUTES_PER_DAY = 24 * 60;
// Schedules are time-of-day estimates for the selected trip, not a repeating timetable.
const MAX_TRIP_MINUTES = 12 * 60;
const normalizeStation = (name: string) => name.trim().toLowerCase();

function clockLabel(minutes: number): string {
  const time = minutes % MINUTES_PER_DAY;
  const hour = Math.floor(time / 60);
  const minute = String(time % 60).padStart(2, '0');
  return `${String(hour % 12 || 12).padStart(2, '0')}:${minute} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** Match the hovered station against the actual advisory segment, not all route alerts. */
export function stationMapAlerts(station: StationNode, alerts: readonly MapSegmentAlert[]): MapSegmentAlert[] {
  const name = normalizeStation(station.name);
  const id = normalizeStation(station.id);
  return alerts.filter(alert => {
    if (alert.corridor !== 'General' && !station.corridors.includes(alert.corridor)) return false;
    const from = normalizeStation(alert.from);
    const to = normalizeStation(alert.to);
    if ([name, id].some(key => key === from || key === to)) return true;

    const corridor = CORRIDOR_STATIONS[`${alert.corridor} Line`]
      ?? CORRIDOR_LINES.find(line => line.name === alert.corridor)?.nodes;
    if (!corridor) return false;
    const names = corridor.map(normalizeStation);
    const stationIndex = names.indexOf(name);
    const fromIndex = names.indexOf(from);
    const toIndex = names.indexOf(to);
    return stationIndex >= 0 && fromIndex >= 0 && toIndex >= 0
      && stationIndex >= Math.min(fromIndex, toIndex)
      && stationIndex <= Math.max(fromIndex, toIndex);
  });
}

export interface StationTimeEstimate {
  time: string;
  nextDay: boolean;
  kind: 'Departure' | 'Arrival' | 'Stop ETA';
  service: string;
  crowd: ReturnType<typeof estimateCrowdComfort>;
}

/**
 * Uses current planner schedules only. A row without per-stop times supports
 * its origin, not a guessed stop elsewhere on the map.
 */
export function nextStationTime(
  station: StationNode,
  origin: string,
  destination: string,
  referenceTime: string,
  schedules: readonly ScheduleRow[],
): StationTimeEstimate | null {
  const reference = normalizeTimeInput(referenceTime);
  if (reference === null) return null;
  const name = normalizeStation(station.name);
  const id = normalizeStation(station.id);
  const isStation = (candidate: string) => [name, id].includes(normalizeStation(candidate));
  let best: { wait: number; estimate: StationTimeEstimate } | null = null;

  for (const row of schedules) {
    if (row.status === 'Cancelled') continue;
    const departure = normalizeTimeInput(row.adjustedDeparture);
    if (departure === null) continue;
    const stops = row.stopByStop;
    const index = stops?.findIndex(stop => isStation(stop.station)) ?? -1;
    if (stops?.length ? index < 0 : !isStation(origin)) continue;

    const offset = index >= 0 ? stops![index].timeOffsetMins : 0;
    if (!Number.isInteger(offset) || offset < 0 || offset > MAX_TRIP_MINUTES) continue;
    // Lift clock values around the selected departure. Earlier rows do not
    // become tomorrow's services just because their clock time is smaller.
    const departureOffset = (departure - reference + MINUTES_PER_DAY + MAX_TRIP_MINUTES) % MINUTES_PER_DAY - MAX_TRIP_MINUTES;
    const wait = departureOffset + offset;
    if (wait < 0 || wait >= MAX_TRIP_MINUTES || (best && wait >= best.wait)) continue;

    const stationMinutes = reference + wait;
    const time = clockLabel(stationMinutes);
    const kind = index < 0 || index === 0 ? 'Departure'
      : index === stops!.length - 1 ? 'Arrival' : 'Stop ETA';
    best = {
      wait,
      estimate: {
        time, nextDay: stationMinutes >= MINUTES_PER_DAY, kind, service: row.lineOrRoute,
        crowd: estimateCrowdComfort({ ...row, adjustedDeparture: time }, origin, destination),
      },
    };
  }
  return best?.estimate ?? null;
}
