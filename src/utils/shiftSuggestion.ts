/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { formatClock, normalizeTimeInput } from '../services/commuteAnalyzer';
import { estimateCrowdComfort, type CrowdLevel } from './crowdComfort';

export const SHIFT_WINDOW_MINUTES = 30;
/** Same step as the departure time slider, so a suggestion is always a time the user could pick. */
export const SHIFT_STEP_MINUTES = 5;

const MINUTES_PER_DAY = 1440;
const CROWD_RANK: Record<CrowdLevel, number> = { Low: 0, Moderate: 1, High: 2 };

export interface CrowdShift {
  /** Negative when the suggested departure is earlier. */
  offsetMinutes: number;
  from: CrowdLevel;
  to: CrowdLevel;
}

export interface ShiftSuggestion extends CrowdShift {
  departureTime: string;
}

/**
 * Finds the closest departure with a lower crowd level than the chosen one.
 * If an earlier and a later option are equally close, the quieter one wins,
 * then the earlier one, so the user does not arrive late.
 * `levelAt` always receives minutes within one day (0–1439), including across midnight.
 */
export function findNearestLowerCrowd(
  departureMinutes: number,
  levelAt: (minutes: number) => CrowdLevel,
): CrowdShift | null {
  const from = levelAt(departureMinutes);

  for (let distance = SHIFT_STEP_MINUTES; distance <= SHIFT_WINDOW_MINUTES; distance += SHIFT_STEP_MINUTES) {
    const [earlier, later] = [-distance, distance].map((offsetMinutes) => ({
      offsetMinutes,
      from,
      to: levelAt((departureMinutes + offsetMinutes + MINUTES_PER_DAY) % MINUTES_PER_DAY),
    }));
    const best = CROWD_RANK[later.to] < CROWD_RANK[earlier.to] ? later : earlier;
    if (CROWD_RANK[best.to] < CROWD_RANK[from]) return best;
  }

  return null;
}

/** Suggests a quieter local-train departure, or null when there is none in range. */
export function suggestDepartureShift(
  travelTime: string,
  origin: string,
  destination: string,
): ShiftSuggestion | null {
  const departureMinutes = normalizeTimeInput(travelTime);
  if (departureMinutes === null) return null;

  const shift = findNearestLowerCrowd(
    departureMinutes,
    // Only non-train services have no estimate, and this always asks about a train.
    (minutes) => estimateCrowdComfort({ mode: 'Train', adjustedDeparture: formatClock(minutes) }, origin, destination)!.level,
  );
  return shift && { ...shift, departureTime: formatClock(departureMinutes + shift.offsetMinutes) };
}
