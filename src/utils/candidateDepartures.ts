/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CommuteModeFilter, ScheduleRow } from '../types/commute';

/** Step 2 shows this many cards. */
export const CANDIDATE_CARD_COUNT = 3;

export type CandidateDepartures =
  | { kind: 'results'; candidates: ScheduleRow[]; usedFallback: boolean }
  /** The mode filter hid every departure, so Step 2 shows an empty state instead of blank space. */
  | { kind: 'filtered-out'; candidates: [] };

export interface CandidateDepartureInput {
  origin: string;
  destination: string;
  /** The departure the user picked, in minutes after midnight. */
  travelMinutes: number;
  modeFilter: CommuteModeFilter;
  /** Same clock formatter the planner uses, passed in so this stays a pure helper. */
  formatTime: (minutes: number) => string;
}

const FALLBACK_TRAINS = [
  { offset: 0, line: 'Fast Local', trainType: 'Fast' as const, duration: 38, adjusted: 42, status: 'On Time' as const, note: 'Estimated departure (no live match)', platform: 'Platform 2' },
  { offset: 6, line: 'Slow Local', trainType: 'Slow' as const, duration: 46, adjusted: 50, status: 'Delayed' as const, note: 'Estimated departure, minor delay possible', platform: 'Platform 1' },
  { offset: 14, line: 'Fast Local', trainType: 'Fast' as const, duration: 39, adjusted: 45, status: 'Delayed' as const, note: 'Estimated departure, running a few mins late', platform: 'Platform 3' },
];

/** Estimated train rows used when the analyzer returns fewer departures than Step 2 needs. */
export function fallbackTrainDepartures(input: CandidateDepartureInput, count = CANDIDATE_CARD_COUNT): ScheduleRow[] {
  return FALLBACK_TRAINS.slice(0, count).map((train, i) => {
    const time = input.formatTime(input.travelMinutes + train.offset);
    return {
      id: `fallback-${input.origin}-${input.destination}-${i + 1}`,
      mode: 'Train',
      lineOrRoute: `${train.line} (estimated)`,
      trainType: train.trainType,
      scheduledDeparture: time,
      adjustedDeparture: time,
      durationMins: train.duration,
      adjustedDurationMins: train.adjusted,
      status: train.status,
      statusNote: train.note,
      platformOrFrequency: train.platform,
      stopByStop: [
        { station: input.origin, timeOffsetMins: 0 },
        { station: input.destination, timeOffsetMins: train.adjusted },
      ],
    };
  });
}

/**
 * Picks the cards for Step 2 ("Choose Your Ride").
 * Trains get topped up with estimated departures so short trips never render an empty grid.
 * A BEST-only filter with no buses returns `filtered-out`, because padding it with trains
 * would show the wrong mode.
 */
export function buildCandidateDepartures(schedules: readonly ScheduleRow[], input: CandidateDepartureInput): CandidateDepartures {
  const visible = schedules.filter((sch) =>
    input.modeFilter === 'All' || (input.modeFilter === 'Train' ? sch.mode === 'Train' : sch.mode === 'BEST'),
  );
  const candidates = visible.slice(0, CANDIDATE_CARD_COUNT);

  if (candidates.length >= CANDIDATE_CARD_COUNT) return { kind: 'results', candidates, usedFallback: false };
  if (input.modeFilter === 'BEST') {
    return candidates.length > 0
      ? { kind: 'results', candidates, usedFallback: false }
      : { kind: 'filtered-out', candidates: [] };
  }

  const padding = fallbackTrainDepartures(input, CANDIDATE_CARD_COUNT - candidates.length);
  return { kind: 'results', candidates: [...candidates, ...padding], usedFallback: true };
}
