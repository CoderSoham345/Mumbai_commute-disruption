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

export interface IcsTripEvent {
  origin: string;
  destination: string;
  departureTime: string; // e.g. "08:30 AM" or "21:30"
  arrivalTime: string;   // e.g. "09:15 AM" or "22:15"
  date?: string;         // YYYY-MM-DD or defaults to today
  summary?: string;
  description?: string;
  /** Optional last-mile BEST feeder leg appended to description and event end time. */
  feederLeg?: FeederLeg | null;
  /** Set true when `arrivalTime` already includes `feederLeg.totalMinutes`. */
  feederIncludedInArrival?: boolean;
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

/**
 * Parses time string (e.g. "08:30 AM", "21:30") into { hours, minutes } in 24-hr format.
 */
function parseTimeToHoursMins(timeStr: string): { hours: number; minutes: number } {
  if (!timeStr) return { hours: 8, minutes: 30 };
  const upper = timeStr.trim().toUpperCase();
  const isPm = upper.includes('PM');
  const isAm = upper.includes('AM');
  const clean = upper.replace(/AM|PM/g, '').trim();
  const [hStr, mStr] = clean.split(':');
  let hours = parseInt(hStr, 10);
  let minutes = parseInt(mStr || '0', 10);
  if (isNaN(hours)) hours = 8;
  if (isNaN(minutes)) minutes = 0;

  if (isPm && hours < 12) hours += 12;
  if (isAm && hours === 12) hours = 0;
  return { hours, minutes };
}

/**
 * Generates an iCalendar (.ics) string for the commute trip with Asia/Kolkata timezone awareness and midnight rollover handling.
 */
export function generateIcsContent(event: IcsTripEvent): string {
  const baseDate = event.date ? new Date(event.date) : new Date();
  if (isNaN(baseDate.getTime())) {
    baseDate.setTime(Date.now());
  }

  const dep = parseTimeToHoursMins(event.departureTime);
  const arr = parseTimeToHoursMins(event.arrivalTime);

  const start = new Date(baseDate);
  start.setHours(dep.hours, dep.minutes, 0, 0);

  const end = new Date(baseDate);
  end.setHours(arr.hours, arr.minutes, 0, 0);

  // Midnight rollover handling: if end time is earlier than or equal to start time, push end to next day
  if (end.getTime() <= start.getTime()) {
    end.setDate(end.getDate() + 1);
  }

  if (event.feederLeg && !event.feederIncludedInArrival) {
    end.setMinutes(end.getMinutes() + Math.max(0, Math.round(event.feederLeg.totalMinutes)));
  }

  const formatDate = (d: Date) => {
    return d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  };

  const nowStamp = formatDate(new Date());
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
    `UID:aura-commute-${Date.now()}@mumbai.ai`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART;TZID=Asia/Kolkata:${dtStart.replace('Z', '')}`,
    `DTEND;TZID=Asia/Kolkata:${dtEnd.replace('Z', '')}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    `LOCATION:${escapeIcsText(`${event.origin} to ${event.destination}, Mumbai`)}`,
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
