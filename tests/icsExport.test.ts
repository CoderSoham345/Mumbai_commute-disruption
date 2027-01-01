import test from 'node:test';
import assert from 'node:assert/strict';
import { createDepartureReminderIcs } from '../src/utils/icsExport';

function extractTimestamps(ics: string): { dtStart: string; dtEnd: string } {
  const startMatch = /DTSTART;TZID=Asia\/Kolkata:(\d{8}T\d{6})/.exec(ics);
  const endMatch = /DTEND;TZID=Asia\/Kolkata:(\d{8}T\d{6})/.exec(ics);
  assert.ok(startMatch, 'Expected DTSTART in Asia/Kolkata');
  assert.ok(endMatch, 'Expected DTEND in Asia/Kolkata');
  return { dtStart: startMatch[1], dtEnd: endMatch[1] };
}

test('rolls DTEND to the next calendar day when trip crosses midnight (23:45 -> 00:20)', () => {
  const calendar = createDepartureReminderIcs({
    origin: 'Bhandup',
    destination: 'CSMT',
    departureTime: '23:45',
    recommendedWindow: { label: 'Late Night Local', departureTime: '23:45', arrivalTime: '00:20' },
    eventDate: new Date('2026-12-03T12:00:00Z'), // 17:30 IST on 2026-12-03
  });

  const { dtStart, dtEnd } = extractTimestamps(calendar);
  assert.equal(dtStart, '20261203T234500');
  assert.equal(dtEnd, '20261204T002000');
  assert.ok(dtEnd > dtStart);
});

test('rolls DTEND to the next calendar day for short midnight crossing (23:55 -> 00:05)', () => {
  const calendar = createDepartureReminderIcs({
    origin: 'Dadar',
    destination: 'Kurla',
    departureTime: '23:55',
    recommendedWindow: { label: 'Selected', departureTime: '23:55', arrivalTime: '00:05' },
    eventDate: new Date('2026-12-03T12:00:00Z'),
  });

  const { dtStart, dtEnd } = extractTimestamps(calendar);
  assert.equal(dtStart, '20261203T235500');
  assert.equal(dtEnd, '20261204T000500');
  assert.ok(dtEnd > dtStart);
});

test('handles month and year rollover cleanly (2026-12-31 23:45 -> 2027-01-01 00:20)', () => {
  const calendar = createDepartureReminderIcs({
    origin: 'Bhandup',
    destination: 'CSMT',
    departureTime: '23:45',
    recommendedWindow: { label: 'New Year Eve', departureTime: '23:45', arrivalTime: '00:20' },
    eventDate: new Date('2026-12-31T12:00:00Z'), // 17:30 IST on 2026-12-31
  });

  const { dtStart, dtEnd } = extractTimestamps(calendar);
  assert.equal(dtStart, '20261231T234500');
  assert.equal(dtEnd, '20270101T002000');
  assert.ok(dtEnd > dtStart);
});

test('keeps DTEND on the same date for normal same-day trips (09:00 -> 09:45)', () => {
  const calendar = createDepartureReminderIcs({
    origin: 'Andheri',
    destination: 'Churchgate',
    departureTime: '09:00',
    recommendedWindow: { label: 'Morning Fast', departureTime: '09:00', arrivalTime: '09:45' },
    eventDate: new Date('2026-12-03T02:00:00Z'), // 07:30 IST on 2026-12-03
  });

  const { dtStart, dtEnd } = extractTimestamps(calendar);
  assert.equal(dtStart, '20261203T090000');
  assert.equal(dtEnd, '20261203T094500');
  assert.ok(dtEnd > dtStart);
});

test('produces valid RFC 5545 ICS structure with VCALENDAR, VEVENT, DTSTART, DTEND, and 15m default fallback', () => {
  const calendar = createDepartureReminderIcs({
    origin: 'Bhandup, West',
    destination: 'CSMT',
    departureTime: '11:50 PM',
    recommendedWindow: { label: 'BEST WINDOW', departureTime: '11:50 PM' },
    disruptionReason: 'Block; signal delay',
    eventDate: new Date('2026-12-03T12:00:00Z'),
  });

  assert.match(calendar, /^BEGIN:VCALENDAR\r\nVERSION:2\.0/);
  assert.match(calendar, /BEGIN:VTIMEZONE\r\nTZID:Asia\/Kolkata/);
  assert.match(calendar, /BEGIN:VEVENT\r\n/);
  assert.match(calendar, /END:VEVENT\r\nEND:VCALENDAR\r\n$/);
  assert.match(calendar, /SUMMARY:Depart: Bhandup\\, West to CSMT/);

  const { dtStart, dtEnd } = extractTimestamps(calendar);
  assert.equal(dtStart, '20261203T235000');
  assert.equal(dtEnd, '20261204T000500');
  assert.ok(dtEnd > dtStart);

  for (const line of calendar.split('\r\n')) {
    assert.ok(new TextEncoder().encode(line).length <= 75, `ICS line exceeds 75 octets: ${line}`);
  }
});
