/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';

export const TEXT_DEBOUNCE_MS = 250;
export const SLIDER_DEBOUNCE_MS = 150;

/**
 * Schedules `onSettle` after `delayMs` and returns a cancellation callback so
 * rapid intermediate updates do not trigger redundant work.
 */
export function scheduleDebounced(delayMs: number, onSettle: () => void): () => void {
  const safeDelay = Math.max(0, delayMs);
  if (safeDelay === 0) {
    onSettle();
    return () => {};
  }
  const timer = setTimeout(onSettle, safeDelay);
  return () => {
    clearTimeout(timer);
  };
}

/**
 * Returns a debounced copy of `value` that updates only after `delayMs`
 * elapses without further changes.
 */
export function useDebounce<T>(value: T, delayMs: number = TEXT_DEBOUNCE_MS): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    return scheduleDebounced(delayMs, () => {
      setDebounced(value);
    });
  }, [value, delayMs]);

  return debounced;
}
