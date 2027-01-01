import { normalizeClockInput } from './timeParser';

/** Suggest a same-day return eight hours later, within the planner's 5-minute time range. */
export function suggestReturnTime(outbound: string): string | null {
  const normalized = normalizeClockInput(outbound);
  if (!normalized) return null;
  const match = /^(\d{2}):(\d{2}) (AM|PM)$/.exec(normalized);
  if (!match) return null;
  const minutes = (Number(match[1]) % 12 + (match[3] === 'PM' ? 12 : 0)) * 60 + Number(match[2]);
  if (minutes >= 23 * 60 + 55) return null;
  const suggested = Math.min(23 * 60 + 55, minutes + 8 * 60);
  const hour = Math.floor(suggested / 60);
  return `${String(hour % 12 || 12).padStart(2, '0')}:${String(suggested % 60).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}
