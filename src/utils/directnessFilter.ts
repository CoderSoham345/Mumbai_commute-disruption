import { analyzeTripTransfers } from '../engine/multiLegAnalyzer';
import type { ScheduleRow } from '../types/commute';

export interface OneTransferAlternative {
  schedule: ScheduleRow;
  hubName: string;
}

export interface DirectnessFilterResult {
  visibleCandidates: ScheduleRow[];
  nearestOneTransfer: OneTransferAlternative | null;
}

/** Counts required rail transfers for a candidate schedule row (0 = direct). */
export function countScheduleTransfers(
  schedule: ScheduleRow,
  origin: string,
  destination: string,
): { transferCount: number; firstHubName: string | null } {
  if (schedule.mode !== 'Train') {
    return { transferCount: 0, firstHubName: null };
  }
  const plan = analyzeTripTransfers({
    origin,
    destination,
    routePath: schedule.routePath,
  });
  return {
    transferCount: plan.transfers.length,
    firstHubName: plan.transfers[0]?.station ?? null,
  };
}

/**
 * Filters Step 2 ride candidates by directness (0 transfers) when `directOnly`
 * is enabled, and identifies the nearest 1-transfer alternative when zero direct
 * routes exist.
 */
export function filterByDirectness(
  candidates: readonly ScheduleRow[],
  options: { origin: string; destination: string; directOnly: boolean },
): DirectnessFilterResult {
  if (!options.directOnly) {
    return {
      visibleCandidates: [...candidates],
      nearestOneTransfer: null,
    };
  }

  const visibleCandidates: ScheduleRow[] = [];
  let nearestOneTransfer: OneTransferAlternative | null = null;

  for (const schedule of candidates) {
    const { transferCount, firstHubName } = countScheduleTransfers(
      schedule,
      options.origin,
      options.destination,
    );
    if (transferCount === 0) {
      visibleCandidates.push(schedule);
    } else if (transferCount === 1 && nearestOneTransfer === null && firstHubName) {
      nearestOneTransfer = { schedule, hubName: firstHubName };
    }
  }

  return {
    visibleCandidates,
    nearestOneTransfer: visibleCandidates.length === 0 ? nearestOneTransfer : null,
  };
}
