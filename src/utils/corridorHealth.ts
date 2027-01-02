/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { SeverityType } from '../types/commute';
import { normalizeMultilingual, inferCorridor, inferSeverity } from '../services/commuteAnalyzer';
import { splitAdvisories } from './advisoryTimeline';
import { MAP_CORRIDORS, type MapCorridor } from './corridorFilter';

export type CorridorHealthStatus = 'Normal' | 'Delayed' | 'Disrupted';

export interface CorridorHealthItem {
  corridor: MapCorridor;
  status: CorridorHealthStatus;
}

const DISRUPTED_SEVERITIES: ReadonlySet<SeverityType> = new Set(['Block', 'Cancellation', 'Diversion']);

function statusForSeverity(severity: SeverityType): CorridorHealthStatus {
  return DISRUPTED_SEVERITIES.has(severity) ? 'Disrupted' : 'Delayed';
}

/** Worst advisory severity per corridor from the current advisory text. */
export function deriveCorridorHealth(rawAdvisoriesText: string): CorridorHealthItem[] {
  const statuses = new Map<MapCorridor, CorridorHealthStatus>(MAP_CORRIDORS.map((corridor) => [corridor, 'Normal']));

  for (const chunk of splitAdvisories(rawAdvisoriesText)) {
    const corridor = inferCorridor(normalizeMultilingual(chunk));
    if (!(MAP_CORRIDORS as readonly string[]).includes(corridor)) continue;
    const key = corridor as MapCorridor;
    const next = statusForSeverity(inferSeverity(chunk));
    const current = statuses.get(key)!;
    if (current === 'Disrupted') continue;
    if (next === 'Disrupted' || current === 'Normal') statuses.set(key, next);
  }

  return MAP_CORRIDORS.map((corridor) => ({ corridor, status: statuses.get(corridor)! }));
}
