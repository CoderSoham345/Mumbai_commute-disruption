import { normalizeClockInput } from './timeParser';

const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

export function parseMumbaiClockMinutes(raw: string): number | null {
  const normalized = normalizeClockInput(raw);
  if (normalized === null) return null;
  const match = /^(\d{2}):(\d{2})\s(AM|PM)$/.exec(normalized);
  if (!match) return null;
  const hour12 = Number(match[1]);
  const hour24 = (hour12 % 12) + (match[3] === 'PM' ? 12 : 0);
  return hour24 * 60 + Number(match[2]);
}

export function formatMumbaiClock(minutes: number): string {
  const n = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(n / 60);
  return `${String(h % 12 || 12).padStart(2, '0')}:${String(n % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

export interface MumbaiClock {
  date: string;
  minutes: number;
  clock: string;
}

/** Current wall-clock date and minute in Asia/Kolkata, independent of host timezone. */
export function getMumbaiClock(now: Date = new Date()): MumbaiClock {
  const shifted = new Date(now.getTime() + IST_OFFSET_MS);
  const minutes = shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
  return {
    date: shifted.toISOString().slice(0, 10),
    minutes,
    clock: formatMumbaiClock(minutes),
  };
}

export function mumbaiDateOffset(now: Date, offsetDays: number): string {
  return new Date(now.getTime() + IST_OFFSET_MS + offsetDays * DAY_MS).toISOString().slice(0, 10);
}

export function currentMumbaiClock(now: Date = new Date()): string {
  return getMumbaiClock(now).clock;
}

/** True when the selected clock time is earlier than the current minute in Mumbai on the scheduled day. */
export function isPastMumbaiDeparture(
  time: string,
  scheduledDate: string | null | undefined = null,
  now: Date = new Date(),
): boolean {
  const minutes = parseMumbaiClockMinutes(time);
  if (minutes === null) return false;
  const mumbai = getMumbaiClock(now);
  if (scheduledDate && scheduledDate > mumbai.date) return false;
  return minutes < mumbai.minutes;
}
