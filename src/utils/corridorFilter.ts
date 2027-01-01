/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/** Corridors the map can show, in chip order. BEST is the feeder bus layer. */
export const MAP_CORRIDORS = ['Central', 'Western', 'Harbour', 'Trans-Harbour', 'BEST'] as const;
export type MapCorridor = (typeof MAP_CORRIDORS)[number];

export const CORRIDOR_CHIP_LABELS: Record<MapCorridor, string> = {
  Central: 'Central',
  Western: 'Western',
  Harbour: 'Harbour',
  'Trans-Harbour': 'Trans-Harbour',
  BEST: 'BEST Feeder',
};

const inChipOrder = (corridors: Iterable<string>): MapCorridor[] => {
  const set = new Set(corridors);
  return MAP_CORRIDORS.filter((corridor) => set.has(corridor));
};

/** Turns one corridor on or off. Turning off the last one brings them all back, so the map is never empty. */
export function toggleCorridor(active: readonly string[], corridor: MapCorridor): MapCorridor[] {
  if (!active.includes(corridor)) return inChipOrder([...active, corridor]);
  const next = inChipOrder(active.filter((c) => c !== corridor));
  return next.length > 0 ? next : [...MAP_CORRIDORS];
}

/** Shows only this corridor. Soloing the one that is already soloed shows them all again. */
export function soloCorridor(active: readonly string[], corridor: MapCorridor): MapCorridor[] {
  return isSoloed(active, corridor) ? [...MAP_CORRIDORS] : [corridor];
}

export function isSoloed(active: readonly string[], corridor: MapCorridor): boolean {
  return active.length === 1 && active[0] === corridor;
}

export function allCorridorsActive(active: readonly string[]): boolean {
  return MAP_CORRIDORS.every((corridor) => active.includes(corridor));
}
