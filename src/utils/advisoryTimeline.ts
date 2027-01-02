/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { normalizeClockInput } from './timeParser';

export interface AdvisoryTimelineEntry {
  text: string;
  /** When the advisory was issued if it says so, otherwise when it was first pasted. */
  timestampMs: number;
}

export const STALE_ADVISORY_MS = 4 * 60 * 60_000;

const ADVISORY_SEPARATOR = '\n---\n';
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const IST_OFFSET_MS = 330 * MINUTE_MS;
/** A phone clock slightly behind the publisher's must not push an advisory back a whole day. */
const CLOCK_SKEW_MS = 10 * MINUTE_MS;

// Only an explicit label counts: "from 11:05 AM to 03:55 PM" is a block window, not an issue time.
const ISSUED_AT = /\b(?:updated|issued|posted|published|as (?:of|on))(?:\s+(?:at|on))?\s*[:\-]?\s*(\d{1,2}):(\d{2})(?!:?\d)(?:\s*([ap])\.?m\b)?/i;

/** Splits raw advisory text into single notices, on blank lines or `---`. */
export function splitAdvisories(rawText: string): string[] {
  return rawText.split(/\n\s*\n|\n?---\n?/).map((part) => part.trim()).filter(Boolean);
}

/**
 * Reads an "Updated 10:30 AM" style label as the latest such moment in IST that is not in the future.
 * Returns `null` when the advisory has no label or the clock is invalid.
 */
export function parseAdvisoryTimestamp(text: string, nowMs: number): number | null {
  const match = ISSUED_AT.exec(text);
  if (!match) return null;
  const clock = normalizeClockInput(`${match[1]}:${match[2]}${match[3] ? ` ${match[3]}M` : ''}`);
  if (!clock) return null;

  const hour = (Number(clock.slice(0, 2)) % 12) + (clock.endsWith('PM') ? 12 : 0);
  const startOfDay = Math.floor((nowMs + IST_OFFSET_MS) / DAY_MS) * DAY_MS - IST_OFFSET_MS;
  const issuedAt = startOfDay + (hour * 60 + Number(clock.slice(3, 5))) * MINUTE_MS;
  if (issuedAt > nowMs + CLOCK_SKEW_MS) return issuedAt - DAY_MS;
  return Math.min(issuedAt, nowMs);
}

/** Rebuilds the timeline for `rawText`. Advisories that were already there keep their timestamp. */
export function syncAdvisoryTimeline(
  previous: readonly AdvisoryTimelineEntry[],
  rawText: string,
  nowMs: number,
): AdvisoryTimelineEntry[] {
  const known = new Map(previous.map((entry) => [entry.text, entry.timestampMs]));
  return splitAdvisories(rawText).map((text) => ({
    text,
    timestampMs: known.get(text) ?? parseAdvisoryTimestamp(text, nowMs) ?? nowMs,
  }));
}

export function isStaleAdvisory(entry: AdvisoryTimelineEntry, nowMs: number, maxAgeMs = STALE_ADVISORY_MS): boolean {
  return nowMs - entry.timestampMs > maxAgeMs;
}

/** Returns the advisory text without its stale entries, or `''` when none are left. */
export function pruneStaleAdvisories(
  entries: readonly AdvisoryTimelineEntry[],
  nowMs: number,
  maxAgeMs = STALE_ADVISORY_MS,
): string {
  return entries
    .filter((entry) => !isStaleAdvisory(entry, nowMs, maxAgeMs))
    .map((entry) => entry.text)
    .join(ADVISORY_SEPARATOR);
}

export type AdvisoryAge = { unit: 'now' } | { unit: 'minutes' | 'hours'; count: number };

/** Age in the largest whole unit, for labels such as "Just now" or "2h ago". */
export function getAdvisoryAge(timestampMs: number, nowMs: number): AdvisoryAge {
  const minutes = Math.floor(Math.max(0, nowMs - timestampMs) / MINUTE_MS);
  if (minutes < 1) return { unit: 'now' };
  return minutes < 60 ? { unit: 'minutes', count: minutes } : { unit: 'hours', count: Math.floor(minutes / 60) };
}
