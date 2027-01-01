/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { normalizeTimeInput } from '../services/commuteAnalyzer';

export const COMMUTE_HISTORY_STORAGE_KEY = 'aura.commute-history.v1';
export const MAX_HISTORY_ENTRIES = 100;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

const MORNING_PEAK_START = 8 * 60; // 08:00 IST
const MORNING_PEAK_END = 11 * 60; // 11:00 IST
const EVENING_PEAK_START = 17 * 60 + 30; // 17:30 IST
const EVENING_PEAK_END = 21 * 60; // 21:00 IST

export interface LockedTripEntry {
  id: string;
  origin: string;
  destination: string;
  corridor: string;
  departureTime: string;
  isPeakHour: boolean;
  shiftedMinutes: number;
  estimatedMinutesSaved: number;
  timestampMs: number;
}

export interface RecordLockedTripInput {
  origin: string;
  destination: string;
  departureTime: string;
  shiftedMinutes?: number;
  estimatedMinutesSaved?: number;
  timestampMs?: number;
}

export interface WeeklyCommuteSummary {
  totalTrips: number;
  topCorridor: string | null;
  topCorridorCount: number;
  peakTrips: number;
  offPeakTrips: number;
  minutesSaved: number;
  commuteStreakDays: number;
}

type HistoryStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function storageOrNull(): HistoryStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function isPeakDeparture(departureTime: string): boolean {
  const mins = normalizeTimeInput(departureTime);
  if (mins === null) return false;
  return (
    (mins >= MORNING_PEAK_START && mins <= MORNING_PEAK_END) ||
    (mins >= EVENING_PEAK_START && mins <= EVENING_PEAK_END)
  );
}

export function formatCorridorLabel(origin: string, destination: string): string {
  const from = origin.trim();
  const to = destination.trim();
  if (!from || !to) return '';
  return `${from} → ${to}`;
}

function isValidEntry(candidate: unknown): candidate is LockedTripEntry {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return false;
  const record = candidate as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    record.id.length > 0 &&
    typeof record.origin === 'string' &&
    record.origin.trim().length > 0 &&
    typeof record.destination === 'string' &&
    record.destination.trim().length > 0 &&
    typeof record.corridor === 'string' &&
    record.corridor.trim().length > 0 &&
    typeof record.departureTime === 'string' &&
    typeof record.isPeakHour === 'boolean' &&
    typeof record.shiftedMinutes === 'number' &&
    Number.isFinite(record.shiftedMinutes) &&
    record.shiftedMinutes >= 0 &&
    typeof record.estimatedMinutesSaved === 'number' &&
    Number.isFinite(record.estimatedMinutesSaved) &&
    record.estimatedMinutesSaved >= 0 &&
    typeof record.timestampMs === 'number' &&
    Number.isFinite(record.timestampMs) &&
    record.timestampMs > 0
  );
}

export function loadCommuteHistory(storage: HistoryStorage | null = storageOrNull()): LockedTripEntry[] {
  try {
    const raw = storage?.getItem(COMMUTE_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidEntry).slice(-MAX_HISTORY_ENTRIES);
  } catch {
    return [];
  }
}

export function recordLockedTrip(
  history: readonly LockedTripEntry[],
  input: RecordLockedTripInput,
  storage: HistoryStorage | null = storageOrNull(),
): LockedTripEntry[] {
  const origin = input.origin.trim();
  const destination = input.destination.trim();
  const corridor = formatCorridorLabel(origin, destination);
  if (!corridor) return [...history];

  const timestampMs =
    typeof input.timestampMs === 'number' && Number.isFinite(input.timestampMs) && input.timestampMs > 0
      ? input.timestampMs
      : Date.now();
  const shiftedMinutes = Math.max(0, Math.round(input.shiftedMinutes ?? 0));
  const estimatedMinutesSaved = Math.max(0, Math.round(input.estimatedMinutesSaved ?? 0));
  const entry: LockedTripEntry = {
    id: `${timestampMs}-${history.length}`,
    origin,
    destination,
    corridor,
    departureTime: input.departureTime.trim() || '00:00',
    isPeakHour: isPeakDeparture(input.departureTime),
    shiftedMinutes,
    estimatedMinutesSaved,
    timestampMs,
  };

  const next = [...history, entry].slice(-MAX_HISTORY_ENTRIES);
  try {
    storage?.setItem(COMMUTE_HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Persistence failures must not disrupt route planning offline.
  }
  return next;
}

export function clearCommuteHistory(storage: HistoryStorage | null = storageOrNull()): LockedTripEntry[] {
  try {
    storage?.removeItem(COMMUTE_HISTORY_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors in restricted browser contexts.
  }
  return [];
}

function localDayKey(timestampMs: number): number {
  const date = new Date(timestampMs);
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);
}

function computeStreakDays(history: readonly LockedTripEntry[], nowMs: number): number {
  if (history.length === 0) return 0;
  const activeDays = new Set<number>();
  for (const entry of history) {
    if (entry.timestampMs <= nowMs + 60_000) {
      activeDays.add(localDayKey(entry.timestampMs));
    }
  }
  if (activeDays.size === 0) return 0;

  const today = localDayKey(nowMs);
  let cursor = activeDays.has(today) ? today : activeDays.has(today - 1) ? today - 1 : -1;
  if (cursor < 0) return 0;

  let streak = 0;
  while (activeDays.has(cursor)) {
    streak += 1;
    cursor -= 1;
  }
  return streak;
}

export function summarizeWeeklyCommute(
  history: readonly LockedTripEntry[],
  nowMs: number = Date.now(),
): WeeklyCommuteSummary {
  const cutoffMs = nowMs - WEEK_MS;
  const recent = history.filter(
    (entry) => entry.timestampMs >= cutoffMs && entry.timestampMs <= nowMs + 60_000,
  );

  const corridorStats = new Map<string, { count: number; lastSeen: number }>();
  let peakTrips = 0;
  let offPeakTrips = 0;
  let minutesSaved = 0;

  for (const entry of recent) {
    const existing = corridorStats.get(entry.corridor);
    corridorStats.set(entry.corridor, {
      count: (existing?.count ?? 0) + 1,
      lastSeen: Math.max(existing?.lastSeen ?? 0, entry.timestampMs),
    });
    if (entry.isPeakHour) {
      peakTrips += 1;
    } else {
      offPeakTrips += 1;
    }
    minutesSaved += entry.estimatedMinutesSaved;
  }

  let topCorridor: string | null = null;
  let topCorridorCount = 0;
  let topCorridorLastSeen = -1;

  for (const [corridor, stats] of corridorStats.entries()) {
    if (
      stats.count > topCorridorCount ||
      (stats.count === topCorridorCount && stats.lastSeen > topCorridorLastSeen) ||
      (stats.count === topCorridorCount && stats.lastSeen === topCorridorLastSeen && topCorridor !== null && corridor.localeCompare(topCorridor) < 0)
    ) {
      topCorridor = corridor;
      topCorridorCount = stats.count;
      topCorridorLastSeen = stats.lastSeen;
    }
  }

  return {
    totalTrips: recent.length,
    topCorridor,
    topCorridorCount,
    peakTrips,
    offPeakTrips,
    minutesSaved,
    commuteStreakDays: computeStreakDays(history, nowMs),
  };
}
