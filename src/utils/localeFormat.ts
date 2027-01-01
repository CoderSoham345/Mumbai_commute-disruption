/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { normalizeClockInput } from './timeParser';

export const SUPPORTED_LOCALES = ['en-IN', 'mr-IN', 'hi-IN'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

const IST_OFFSET_MS = 330 * 60_000;
const MINUTES_PER_DAY = 1440;

const MARATHI_DAY_PERIODS: Record<string, string> = {
  सकाळ: 'सकाळी',
  दुपार: 'दुपारी',
  संध्याकाळ: 'संध्याकाळी',
  रात्र: 'रात्री',
};

/** Returns a BCP 47 locale tag with Latin digits enforced for consistent scanning. */
export function resolveLocaleTag(locale: SupportedLocale = 'en-IN'): string {
  return `${locale}-u-nu-latn`;
}

/** Formats finite numeric values with Indian grouping and Latin digits. */
export function formatLocalizedNumber(value: number, locale: SupportedLocale = 'en-IN'): string {
  if (!Number.isFinite(value)) return '';
  return new Intl.NumberFormat(resolveLocaleTag(locale)).format(value);
}

function parseMinutesFromNormalizedClock(normalized: string): number | null {
  const match = /^(\d{2}):(\d{2}) (AM|PM)$/.exec(normalized);
  if (!match) return null;
  const hour12 = Number(match[1]);
  const minutes = Number(match[2]);
  const isPm = match[3] === 'PM';
  const hour24 = (hour12 % 12) + (isPm ? 12 : 0);
  return hour24 * 60 + minutes;
}

/**
 * Formats canonical `HH:MM AM/PM` (or 24-hour) time strings and numeric minutes (0–1439)
 * in IST (`Asia/Kolkata`) using `Intl.DateTimeFormat`. Returns `''` for invalid inputs.
 */
export function formatLocalizedTime(input: string | number, locale: SupportedLocale = 'en-IN'): string {
  let minutes: number | null;
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input < 0 || input >= MINUTES_PER_DAY) return '';
    minutes = Math.floor(input);
  } else {
    const normalized = normalizeClockInput(input);
    minutes = normalized ? parseMinutesFromNormalizedClock(normalized) : null;
  }

  if (minutes === null) return '';

  const date = new Date(Date.UTC(2026, 0, 1, 0, minutes) - IST_OFFSET_MS);
  const tag = resolveLocaleTag(locale);

  if (locale === 'en-IN') {
    const formatter = new Intl.DateTimeFormat(tag, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    });
    return formatter
      .formatToParts(date)
      .map((part) => (part.type === 'dayPeriod' ? part.value.toUpperCase() : part.value))
      .join('')
      .replace(/[\u00A0\u202F]/g, ' ');
  }

  const formatter = new Intl.DateTimeFormat(tag, {
    hour: 'numeric',
    minute: '2-digit',
    dayPeriod: 'long',
    timeZone: 'Asia/Kolkata',
  });

  if (locale === 'mr-IN') {
    return formatter
      .formatToParts(date)
      .map((part) =>
        part.type === 'dayPeriod'
          ? (MARATHI_DAY_PERIODS[part.value] ?? part.value)
          : part.value,
      )
      .join('')
      .replace(/[\u00A0\u202F]/g, ' ');
  }

  return formatter.format(date).replace(/[\u00A0\u202F]/g, ' ');
}

/**
 * Formats genuinely relative minute offsets (positive = future, negative = past, 0 = this minute)
 * using `Intl.RelativeTimeFormat`. Returns `''` for non-finite values.
 */
export function formatRelativeDuration(
  offsetMinutes: number,
  locale: SupportedLocale = 'en-IN',
  style: Intl.RelativeTimeFormatStyle = 'long',
): string {
  if (!Number.isFinite(offsetMinutes)) return '';
  const rounded = Math.round(offsetMinutes);
  const normalized = rounded === 0 ? 0 : rounded;
  return new Intl.RelativeTimeFormat(resolveLocaleTag(locale), {
    numeric: 'auto',
    style,
  }).format(normalized, 'minute');
}
