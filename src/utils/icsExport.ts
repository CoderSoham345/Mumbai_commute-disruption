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
  const description = [
    `Recommended window: ${input.recommendedWindow.label} (${input.recommendedWindow.departureTime})`,
    `Selected departure: ${input.departureTime}`,
    `Disruption: ${input.disruptionReason || 'No relevant disruption found for this trip.'}`,
  ].join('\n');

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
