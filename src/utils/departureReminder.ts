import { parseClock } from '../services/commuteAnalyzer';

/** Uses the same next-occurrence rule and 15-minute lead time as the calendar export. */
export function getDepartureReminderTime(departureTime: string, now: Date): Date | null {
  const minutes = parseClock(departureTime);
  if (minutes === null) return null;

  const departure = new Date(now);
  departure.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  if (departure.getTime() <= now.getTime()) departure.setDate(departure.getDate() + 1);

  return new Date(Math.max(now.getTime(), departure.getTime() - 15 * 60_000));
}

export async function requestDepartureReminderPermission(notification: typeof Notification | undefined): Promise<NotificationPermission | 'unsupported' | 'error'> {
  if (typeof notification !== 'function' || typeof notification.requestPermission !== 'function') return 'unsupported';

  try {
    return notification.permission === 'default' ? await notification.requestPermission() : notification.permission;
  } catch {
    return 'error';
  }
}

export function showDepartureReminder(notification: typeof Notification, origin: string, destination: string, departureTime: string): boolean {
  try {
    if (notification.permission !== 'granted') return false;
    new notification('Departure reminder', { body: `${origin} → ${destination}: your recommended departure is ${departureTime}.` });
    return true;
  } catch {
    return false;
  }
}
