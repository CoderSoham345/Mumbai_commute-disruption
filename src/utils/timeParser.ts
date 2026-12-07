/**
 * Normalizes user-supplied clock strings into strict `HH:MM AM/PM` format.
 * Supports unpadded 12-hour (`9:30 AM`), padded 12-hour (`09:30 am`),
 * and 24-hour (`14:30`, `00:15`, `9:05`) inputs.
 * Returns `null` for genuinely invalid strings.
 */
export function normalizeClockInput(rawTime: string): string | null {
  if (typeof rawTime !== 'string') return null;
  const trimmed = rawTime.trim();
  if (!trimmed) return null;

  const amPmMatch = /^(\d{1,2}):([0-5]\d)\s*(AM|PM)$/i.exec(trimmed);
  if (amPmMatch) {
    const hour = Number(amPmMatch[1]);
    if (hour < 1 || hour > 12) return null;
    const minute = amPmMatch[2];
    const period = amPmMatch[3].toUpperCase();
    return `${String(hour).padStart(2, '0')}:${minute} ${period}`;
  }

  const twentyFourMatch = /^(\d{1,2}):([0-5]\d)$/.exec(trimmed);
  if (twentyFourMatch) {
    const hour24 = Number(twentyFourMatch[1]);
    if (hour24 < 0 || hour24 > 23) return null;
    const minute = twentyFourMatch[2];
    const period = hour24 < 12 ? 'AM' : 'PM';
    const hour12 = hour24 % 12 || 12;
    return `${String(hour12).padStart(2, '0')}:${minute} ${period}`;
  }

  return null;
}
