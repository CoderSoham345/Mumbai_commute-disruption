/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CORRIDOR_STATIONS } from '../data/mumbaiTransitData';
import { normalizeTimeInput } from '../services/commuteAnalyzer';
import type { ScheduleRow } from '../types/commute';
import type { ServiceDay } from './serviceDay';

export type RailDirection = 'inbound' | 'outbound' | 'unknown';
export type CrowdLevel = 'Low' | 'Moderate' | 'High';

export interface CrowdComfortEstimate {
  level: CrowdLevel;
  label: `${CrowdLevel} Crowd`;
  direction: RailDirection;
  reason: string;
}

export const CROWD_DISCLAIMER =
  'Crowd levels are heuristic estimates based on peak hours, direction and service type — not live crowd data.';

const RAIL_CORRIDOR_KEYS = ['Central Line', 'Western Line', 'Harbour Line'] as const;
const MORNING_PEAK_START = 8 * 60; // 08:00 IST
const MORNING_PEAK_END = 11 * 60; // 11:00 IST
const EVENING_PEAK_START = 17 * 60 + 30; // 17:30 IST
const EVENING_PEAK_END = 21 * 60; // 21:00 IST

/**
 * Infers travel direction relative to the Mumbai terminal (CSMT / Churchgate)
 * only when both stations resolve unambiguously to the same rail corridor.
 */
export function inferRailDirection(origin: string, destination: string): RailDirection {
  const from = origin.trim().toLowerCase();
  const to = destination.trim().toLowerCase();
  if (!from || !to || from === to) return 'unknown';

  const matches: RailDirection[] = [];
  for (const key of RAIL_CORRIDOR_KEYS) {
    const stations = CORRIDOR_STATIONS[key];
    if (!stations) continue;
    const fromIdx = stations.findIndex((s) => s.toLowerCase() === from);
    const toIdx = stations.findIndex((s) => s.toLowerCase() === to);
    if (fromIdx < 0 || toIdx < 0) continue;
    matches.push(toIdx < fromIdx ? 'inbound' : 'outbound');
  }

  return matches.length === 1 ? matches[0] : 'unknown';
}

/**
 * Returns a deterministic heuristic crowd estimate for suburban local trains,
 * or null for non-train services (such as BEST buses).
 */
export function estimateCrowdComfort(
  schedule: Pick<ScheduleRow, 'mode' | 'adjustedDeparture' | 'trainType'>,
  origin: string,
  destination: string,
  day: ServiceDay = 'weekday',
): CrowdComfortEstimate | null {
  if (schedule.mode !== 'Train') return null;

  const direction = inferRailDirection(origin, destination);
  const mins = normalizeTimeInput(schedule.adjustedDeparture);

  return estimateAt(mins, direction, schedule.trainType, day);
}

export function estimateCrowdTrend(
  schedule: Pick<ScheduleRow, 'mode' | 'adjustedDeparture' | 'trainType'>,
  origin: string,
  destination: string,
  day: ServiceDay = 'weekday',
) {
  if (schedule.mode !== 'Train') return null;
  const mins = normalizeTimeInput(schedule.adjustedDeparture);
  if (mins === null) return null;

  const direction = inferRailDirection(origin, destination);
  const levelAt = (offset: number) =>
    estimateAt((mins + offset + 1440) % 1440, direction, schedule.trainType, day).level;
  return [levelAt(-30), levelAt(0), levelAt(30)] as const;
}

function estimateAt(
  mins: number | null,
  direction: RailDirection,
  trainType: ScheduleRow['trainType'],
  day: ServiceDay,
): CrowdComfortEstimate {
  const serviceNote = trainType ? ` (${trainType})` : '';

  if (mins === null) {
    return {
      level: 'Moderate',
      label: 'Moderate Crowd',
      direction,
      reason: `Neutral estimate${serviceNote} because departure time could not be parsed.`,
    };
  }

  const isMorningPeak = mins >= MORNING_PEAK_START && mins <= MORNING_PEAK_END;
  const isEveningPeak = mins >= EVENING_PEAK_START && mins <= EVENING_PEAK_END;

  if (!isMorningPeak && !isEveningPeak) {
    return {
      level: 'Low',
      label: 'Low Crowd',
      direction,
      reason: `Off-peak departure window${serviceNote}; estimate does not distinguish crowd levels by service type.`,
    };
  }

  const windowLabel = isMorningPeak ? 'morning peak (08:00–11:00 IST)' : 'evening peak (17:30–21:00 IST)';

  if (direction === 'unknown') {
    return {
      level: 'Moderate',
      label: 'Moderate Crowd',
      direction,
      reason: `During ${windowLabel}${serviceNote}; neutral estimate because corridor direction is ambiguous.`,
    };
  }

  const isPeakDirection =
    (isMorningPeak && direction === 'inbound') ||
    (isEveningPeak && direction === 'outbound');

  if (!isPeakDirection) {
    return {
      level: 'Moderate',
      label: 'Moderate Crowd',
      direction,
      reason: `Counter-peak ${direction} service${serviceNote} during ${windowLabel}; estimate does not distinguish crowd levels by service type.`,
    };
  }

  if (day === 'weekend') {
    return {
      level: 'Moderate',
      label: 'Moderate Crowd',
      direction,
      reason: `Weekend & holiday estimate: ${direction} service${serviceNote} during ${windowLabel} is expected to be less crowded than on a weekday.`,
    };
  }

  return {
    level: 'High',
    label: 'High Crowd',
    direction,
    reason: `Peak-direction ${direction} service${serviceNote} during ${windowLabel}; estimate does not distinguish crowd levels by service type.`,
  };
}
