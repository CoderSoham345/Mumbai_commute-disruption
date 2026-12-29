/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { normalizeClockInput } from './timeParser';

export interface IcsTripEvent {
  origin: string;
  destination: string;
  departureTime: string; // e.g. "08:30 AM" or "21:30"
  arrivalTime: string;   // e.g. "09:15 AM" or "22:15"
  date?: string;         // YYYY-MM-DD in Asia/Kolkata, or defaults to Mumbai today
  transferBufferMins?: number; // Additional transfer time not already included in arrivalTime
  summary?: string;
  description?: string;
}

const IST_OFFSET_MS = 330 * 60_000;

function parseClockMinutes(raw: string): number {
  const normalized = normalizeClockInput(raw);
  if (normalized === null) throw new RangeError('Trip time must use a valid 12-hour or 24-hour clock');
  const [clock, period] = normalized.split(' ');
  const [hour, minute] = clock.split(':').map(Number);
  return (hour % 12 + (period === 'PM' ? 12 : 0)) * 60 + minute;
}

const formatDate = (date: Date) => date.toISOString().replace(/[-:]/g, '').slice(0, 15);

/**
 * Generate a trip in Mumbai civil time, independent of the browser's local timezone.
 * UTC date arithmetic below represents wall-clock fields, not the emitted event instant:
 * the TZID on the event tells calendar clients to interpret those fields in Asia/Kolkata.
 */
export function generateIcsContent(event: IcsTripEvent, now = new Date()): string {
  const day = event.date ?? new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
  const midnight = new Date(`${day}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== day) {
    throw new RangeError('Trip date must be a valid YYYY-MM-DD calendar date');
  }

  const dep = parseClockMinutes(event.departureTime);
  const arr = parseClockMinutes(event.arrivalTime);
  const transferBuffer = event.transferBufferMins ?? 0;
  if (!Number.isSafeInteger(transferBuffer) || transferBuffer < 0) {
    throw new RangeError('Transfer buffer must be a non-negative whole number of minutes');
  }

  const start = new Date(midnight.getTime() + dep * 60_000);
  // Preserve the existing next-day convention for an arrival at or before departure.
  const endMinutes = arr + (arr <= dep ? 1440 : 0) + transferBuffer;
  const end = new Date(midnight.getTime() + endMinutes * 60_000);
  if (!Number.isFinite(end.getTime()) || end.getUTCFullYear() > 9999) {
    throw new RangeError('Transfer buffer or arrival exceeds the supported calendar date range');
  }

  const nowStamp = formatDate(now) + 'Z';
  const dtStart = formatDate(start);
  const dtEnd = formatDate(end);

  const summary = event.summary || `Commute: ${event.origin} to ${event.destination}`;
  const description = event.description || `AURA Mumbai Commute Intelligence Trip Planner. Origin: ${event.origin}, Destination: ${event.destination}. Departure: ${event.departureTime}, Arrival: ${event.arrivalTime}.`;

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AURA Mumbai Commute Intelligence//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Kolkata',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0530',
    'TZOFFSETTO:+0530',
    'TZNAME:IST',
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    `UID:aura-commute-${now.getTime()}@mumbai.ai`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART;TZID=Asia/Kolkata:${dtStart}`,
    `DTEND;TZID=Asia/Kolkata:${dtEnd}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description.replace(/\n/g, '\\n')}`,
    `LOCATION:${event.origin} to ${event.destination}, Mumbai`,
    'STATUS:CONFIRMED',
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'DESCRIPTION:Reminder: Commute departing in 15 minutes',
    'ACTION:DISPLAY',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');
}

/**
 * Triggers browser download of the .ics calendar file.
 */
export function downloadIcsFile(event: IcsTripEvent): void {
  const content = generateIcsContent(event);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `AURA_Commute_${event.origin.replace(/\s+/g, '_')}_to_${event.destination.replace(/\s+/g, '_')}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
