/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { formatFeederLegLine } from '../engine/feederLeg';
import type { FeederLeg } from '../types/commute';
import { normalizeClockInput } from './timeParser';

export interface IcsExportInput {
  origin: string;
  destination: string;
  departureTime: string;
  recommendedWindow: {
    label: string;
    departureTime: string;
    arrivalTime?: string;
  };
  disruptionReason?: string;
  /** Optional last-mile BEST feeder leg appended to description and event end time. */
  feederLeg?: FeederLeg | null;
  /** Set true when `recommendedWindow.arrivalTime` already includes `feederLeg.totalMinutes`. */
  feederIncludedInArrival?: boolean;
  eventDate: Date;
}

const IST_OFFSET_MS = 330 * 60_000;
const DEFAULT_REMINDER_DURATION_MINS = 15;

function parseClockMinutes(raw: string): number | null {
  const normalized = normalizeClockInput(raw);
  if (normalized === null) return null;
  const match = /^(\d{2}):(\d{2})\s(AM|PM)$/.exec(normalized);
  if (!match) return null;
  const hour12 = Number(match[1]);
  const minute = Number(match[2]);
  const period = match[3];
  const hour24 = (hour12 % 12) + (period === 'PM' ? 12 : 0);
  return hour24 * 60 + minute;
}

const escapeIcsText = (value: string) =>
  value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

const foldIcsLine = (line: string) => {
  const encoder = new TextEncoder();
  const folded: string[] = [];
  let current = '';
  let bytes = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (bytes + size > 75) {
      folded.push(current);
      current = ` ${character}`;
      bytes = size + 1;
    } else {
      current += character;
      bytes += size;
    }
  }
  folded.push(current);
  return folded.join('\r\n');
};

const icsLocalDateTime = (date: Date) =>
  new Date(date.getTime() + IST_OFFSET_MS).toISOString().replace(/[-:]/g, '').slice(0, 15);

/**
 * Creates an RFC 5545 .ics calendar reminder in Asia/Kolkata (IST).
 * When an explicit arrivalTime is earlier than departureTime (e.g. 23:45 -> 00:20),
 * DTEND rolls cleanly onto the next calendar day across month and year boundaries.
 */
export function createDepartureReminderIcs(input: IcsExportInput): string {
  const startMinutes = parseClockMinutes(input.recommendedWindow.departureTime);
  if (startMinutes === null) {
    throw new Error('Recommended departure must use a valid 12-hour or 24-hour clock');
  }

  let durationMinutes = DEFAULT_REMINDER_DURATION_MINS;
  if (input.recommendedWindow.arrivalTime !== undefined && input.recommendedWindow.arrivalTime.trim() !== '') {
    const endMinutes = parseClockMinutes(input.recommendedWindow.arrivalTime);
    if (endMinutes === null) {
      throw new Error('Recommended arrival must use a valid 12-hour or 24-hour clock');
    }
    if (endMinutes > startMinutes) {
      durationMinutes = endMinutes - startMinutes;
    } else if (endMinutes < startMinutes) {
      // Trip crosses midnight in Asia/Kolkata: roll DTEND forward by +1 calendar day.
      durationMinutes = 1440 - startMinutes + endMinutes;
    }
  }

  if (input.feederLeg && !input.feederIncludedInArrival) {
    durationMinutes += Math.max(0, Math.round(input.feederLeg.totalMinutes));
  }

  const local = new Date(input.eventDate.getTime() + IST_OFFSET_MS);
  const start = new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 0, startMinutes) - IST_OFFSET_MS,
  );
  if (start.getTime() <= input.eventDate.getTime()) {
    start.setUTCDate(start.getUTCDate() + 1);
  }
  const end = new Date(start.getTime() + durationMinutes * 60_000);

  const stamp = input.eventDate.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const uid = `${start.getTime()}-${encodeURIComponent(`${input.origin}-${input.destination}`)}@mumbai-commute.local`;
  const descriptionLines = [
    `Recommended window: ${input.recommendedWindow.label} (${input.recommendedWindow.departureTime})`,
    `Selected departure: ${input.departureTime}`,
    `Disruption: ${input.disruptionReason || 'No relevant disruption found for this trip.'}`,
  ];
  if (input.feederLeg) {
    descriptionLines.push(formatFeederLegLine(input.feederLeg));
  }
  const description = descriptionLines.join('\n');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Mumbai Commute Disruption//Departure Reminder//EN',
    'CALSCALE:GREGORIAN',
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
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=Asia/Kolkata:${icsLocalDateTime(start)}`,
    `DTEND;TZID=Asia/Kolkata:${icsLocalDateTime(end)}`,
    `SUMMARY:${escapeIcsText(`Depart: ${input.origin} to ${input.destination}`)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    'DESCRIPTION:Time to leave for your commute',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(foldIcsLine)
    .join('\r\n');
}

export interface IcsTripEvent {
  origin: string;
  destination: string;
  departureTime: string; // e.g. "08:30 AM" or "21:30"
  arrivalTime: string;   // e.g. "09:15 AM" or "22:15"
  date?: string;         // YYYY-MM-DD in Asia/Kolkata, or defaults to Mumbai today
  transferBufferMins?: number; // Additional transfer time not already included in arrivalTime
  summary?: string;
  description?: string;
  /** Optional last-mile BEST feeder leg appended to description and event end time. */
  feederLeg?: FeederLeg | null;
  /** Set true when `arrivalTime` already includes `feederLeg.totalMinutes`. */
  feederIncludedInArrival?: boolean;
}

function requireTripClockMinutes(raw: string): number {
  const minutes = parseClockMinutes(raw);
  if (minutes === null) throw new RangeError('Trip time must use a valid 12-hour or 24-hour clock');
  return minutes;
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

  const dep = requireTripClockMinutes(event.departureTime);
  const arr = requireTripClockMinutes(event.arrivalTime);
  const transferBuffer = event.transferBufferMins ?? 0;
  if (!Number.isSafeInteger(transferBuffer) || transferBuffer < 0) {
    throw new RangeError('Transfer buffer must be a non-negative whole number of minutes');
  }
  const feederMinutes =
    event.feederLeg && !event.feederIncludedInArrival
      ? Math.max(0, Math.round(event.feederLeg.totalMinutes))
      : 0;

  const start = new Date(midnight.getTime() + dep * 60_000);
  // Preserve the existing next-day convention for an arrival at or before departure.
  const endMinutes = arr + (arr <= dep ? 1440 : 0) + transferBuffer + feederMinutes;
  const end = new Date(midnight.getTime() + endMinutes * 60_000);
  if (!Number.isFinite(end.getTime()) || end.getUTCFullYear() > 9999) {
    throw new RangeError('Transfer buffer or arrival exceeds the supported calendar date range');
  }

  const nowStamp = formatDate(now) + 'Z';
  const dtStart = formatDate(start);
  const dtEnd = formatDate(end);

  const summary = event.summary || `Commute: ${event.origin} to ${event.destination}`;
  const baseDescription = event.description || `AURA Mumbai Commute Intelligence Trip Planner. Origin: ${event.origin}, Destination: ${event.destination}. Departure: ${event.departureTime}, Arrival: ${event.arrivalTime}.`;
  const description = event.feederLeg
    ? `${baseDescription}\n${formatFeederLegLine(event.feederLeg)}`
    : baseDescription;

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
    'END:VCALENDAR',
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
