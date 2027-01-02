/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { WeatherMode } from '../types/commute';

export const MONSOON_NUDGE_DISMISSED_KEY = 'aura.monsoon-nudge-dismissed.v1';

type SessionStore = Pick<Storage, 'getItem' | 'setItem'>;

function sessionStorageOrNull(): SessionStore | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * Returns the 1-indexed calendar month (1–12) in Asia/Kolkata (IST) for the given Date.
 */
export function getIstMonth(now: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      month: 'numeric',
    }).formatToParts(now);
    const monthPart = parts.find((part) => part.type === 'month')?.value;
    const parsed = monthPart ? Number.parseInt(monthPart, 10) : Number.NaN;
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 12) {
      return parsed;
    }
  } catch {
    // Fallback to fixed IST (+05:30) calculation if Intl timezone lookup is unavailable.
  }
  const istMs = now.getTime() + 330 * 60 * 1000;
  return new Date(istMs).getUTCMonth() + 1;
}

/**
 * Mumbai monsoon season spans June 1 through September 30 (months 6–9 in IST).
 */
export function isMumbaiMonsoonSeason(now: Date = new Date()): boolean {
  const month = getIstMonth(now);
  return month >= 6 && month <= 9;
}

export function shouldShowMonsoonNudge(options: {
  weatherMode: WeatherMode;
  dismissed: boolean;
  now?: Date;
}): boolean {
  if (options.weatherMode !== 'normal' || options.dismissed) {
    return false;
  }
  return isMumbaiMonsoonSeason(options.now);
}

export function loadMonsoonNudgeDismissed(
  storage: SessionStore | null = sessionStorageOrNull(),
): boolean {
  try {
    return storage?.getItem(MONSOON_NUDGE_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveMonsoonNudgeDismissed(
  storage: SessionStore | null = sessionStorageOrNull(),
): void {
  try {
    storage?.setItem(MONSOON_NUDGE_DISMISSED_KEY, '1');
  } catch {
    // Blocked sessionStorage must never interfere with route planning.
  }
}
