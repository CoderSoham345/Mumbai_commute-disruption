/**
 * Parses a clock string ("08:45 AM", "8:45 PM", "21:15", etc.) into minutes since midnight.
 */
function parseMinutesSinceMidnight(timeStr: string): number | null {
  const trimmed = timeStr.trim();
  const match = trimmed.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();

  if (minutes < 0 || minutes > 59) return null;

  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    if (meridiem === 'AM') {
      hours = hours === 12 ? 0 : hours;
    } else {
      hours = hours === 12 ? 12 : hours + 12;
    }
  } else if (hours < 0 || hours > 23) {
    return null;
  }

  return hours * 60 + minutes;
}

/**
 * Formats relative time until a scheduled departure, handling midnight rollover.
 * Returns e.g. "Leaves in 18m", "Leaving now", "Departed 4m ago", or null if invalid.
 */
export function formatTimeUntilDeparture(departureTime: string, now: Date = new Date()): string | null {
  const targetMins = parseMinutesSinceMidnight(departureTime);
  if (targetMins === null || !Number.isFinite(now.getTime())) return null;

  const nowMins = now.getHours() * 60 + now.getMinutes();
  let diff = targetMins - nowMins;

  // Normalize across midnight using the nearest half-day window (-12h .. +12h).
  if (diff < -720) diff += 1440;
  else if (diff > 720) diff -= 1440;

  if (diff === 0) return 'Leaving now';
  if (diff > 0) {
    if (diff < 60) return `Leaves in ${diff}m`;
    const h = Math.floor(diff / 60);
    const m = diff % 60;
    return m === 0 ? `Leaves in ${h}h` : `Leaves in ${h}h ${m}m`;
  }

  const ago = Math.abs(diff);
  if (ago < 60) return `Departed ${ago}m ago`;
  const h = Math.floor(ago / 60);
  const m = ago % 60;
  return m === 0 ? `Departed ${h}h ago` : `Departed ${h}h ${m}m ago`;
}
