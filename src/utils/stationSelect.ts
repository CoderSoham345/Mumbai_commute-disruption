/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { STATION_NAMES } from '../data/stationNames';

export interface ScrollableListLike {
  scrollTop: number;
  clientHeight: number;
}

export interface ScrollableOptionLike {
  offsetTop: number;
  offsetHeight: number;
  scrollIntoView?: (options?: ScrollIntoViewOptions) => void;
}

export const SAME_STATION_ERROR = 'Origin and destination stations must be different.';

function normalizeStationName(value: string): string {
  return value.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
}

// Index every script once. Search is independent of the active display locale.
const searchNames = new Map<string, string[]>();
for (const [station, { mr, hi, aliases = [] }] of Object.entries(STATION_NAMES)) {
  searchNames.set(station, [station, mr, hi, ...aliases].map(normalizeStationName));
}

export function areSameStation(origin: string, destination: string): boolean {
  const normalizedOrigin = origin.trim().toLowerCase();
  const normalizedDestination = destination.trim().toLowerCase();
  return Boolean(normalizedOrigin && normalizedDestination && normalizedOrigin === normalizedDestination);
}

export function filterStationOptions(options: readonly string[], query: string): string[] {
  const normalized = normalizeStationName(query);
  if (!normalized) return [...options];

  const matches: string[] = [];
  for (const station of options) {
    const names = searchNames.get(station) ?? [normalizeStationName(station)];
    // An exact station name takes precedence over longer stops like Kurla Depot.
    if (names.includes(normalized)) return [station];
    if (names.some(name => name.includes(normalized))) matches.push(station);
  }
  return matches;
}

export function getMatchedStationAlias(station: string, query: string): string | null {
  const normalized = normalizeStationName(query);
  if (!normalized || normalized === normalizeStationName(station)) return null;
  return searchNames.get(station)?.includes(normalized) ? normalized : null;
}

export function nextStationHighlightIndex(
  currentIndex: number,
  key: string,
  optionCount: number
): number | null {
  if (!Number.isInteger(optionCount) || optionCount <= 0) return null;

  switch (key) {
    case 'ArrowDown':
      if (currentIndex < 0 || currentIndex >= optionCount - 1) return 0;
      return currentIndex + 1;
    case 'ArrowUp':
      if (currentIndex <= 0 || currentIndex >= optionCount) return optionCount - 1;
      return currentIndex - 1;
    case 'Home':
      return 0;
    case 'End':
      return optionCount - 1;
    default:
      return null;
  }
}

export function scrollActiveOptionIntoView(
  listEl: ScrollableListLike | null,
  optionEl: ScrollableOptionLike | null
): void {
  if (!optionEl) return;

  if (typeof optionEl.scrollIntoView === 'function') {
    optionEl.scrollIntoView({ block: 'nearest' });
    return;
  }

  if (!listEl) return;
  const optionTop = optionEl.offsetTop;
  const optionBottom = optionTop + optionEl.offsetHeight;
  const viewTop = listEl.scrollTop;
  const viewBottom = viewTop + listEl.clientHeight;

  if (optionTop < viewTop) {
    listEl.scrollTop = optionTop;
  } else if (optionBottom > viewBottom) {
    listEl.scrollTop = optionBottom - listEl.clientHeight;
  }
}
