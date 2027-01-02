import test from 'node:test';
import assert from 'node:assert/strict';
import { createDepartureReminderIcs, generateIcsContent } from '../src/utils/icsExport';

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

const encoder = new TextEncoder();
const unfoldIcs = (ics: string) => ics.replace(/\r\n /g, '');

function assertValidRfc5545(ics: string): string {
  assert.doesNotMatch(ics, /(?<!\r)\n/, 'ICS must not contain bare LF line endings');
  assert.doesNotMatch(ics, /\r(?!\n)/, 'ICS must not contain bare CR line endings');
  assert.ok(ics.endsWith('\r\n'), 'ICS must end with trailing CRLF');

  const physicalLines = ics.split('\r\n');
  assert.equal(physicalLines.at(-1), '', 'ICS should end cleanly after final CRLF');
  for (const line of physicalLines) {
    assert.ok(encoder.encode(line).length <= 75, `ICS line exceeds 75 octets: ${line}`);
  }

  const unfolded = unfoldIcs(ics);
  const stack: string[] = [];
  const seen = new Set<string>();
  for (const line of unfolded.split('\r\n')) {
    if (line.startsWith('BEGIN:')) {
      const component = line.slice('BEGIN:'.length);
      stack.push(component);
      seen.add(component);
    } else if (line.startsWith('END:')) {
      const component = line.slice('END:'.length);
      assert.equal(stack.pop(), component, `Mismatched END:${component}`);
    }
  }
  assert.deepEqual(stack, [], 'All BEGIN components must have matching END components');
  for (const component of ['VCALENDAR', 'VTIMEZONE', 'STANDARD', 'VEVENT', 'VALARM']) {
    assert.ok(seen.has(component), `Missing component ${component}`);
  }

  assert.match(unfolded, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
  assert.match(unfolded, /\r\nPRODID:[^\r\n]+\r\n/);
  assert.match(unfolded, /\r\nCALSCALE:GREGORIAN\r\n/);
  assert.match(unfolded, /\r\nTZID:Asia\/Kolkata\r\n/);
  assert.match(unfolded, /\r\nTZOFFSETFROM:\+0530\r\n/);
  assert.match(unfolded, /\r\nTZOFFSETTO:\+0530\r\n/);
  assert.match(unfolded, /\r\nTZNAME:IST\r\n/);
  assert.match(unfolded, /\r\nUID:[^\r\n]+\r\n/);
  assert.match(unfolded, /\r\nDTSTAMP:\d{8}T\d{6}Z\r\n/);
  assert.match(unfolded, /\r\nDTSTART;TZID=Asia\/Kolkata:\d{8}T\d{6}\r\n/);
  assert.match(unfolded, /\r\nDTEND;TZID=Asia\/Kolkata:\d{8}T\d{6}\r\n/);
  assert.match(unfolded, /\r\nBEGIN:VALARM\r\n/);
  assert.match(unfolded, /\r\nTRIGGER:-PT15M\r\n/);
  assert.match(unfolded, /\r\nACTION:DISPLAY\r\n/);
  assert.match(unfolded, /\r\nDESCRIPTION:[^\r\n]+\r\n/);
  assert.match(unfolded, /\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n$/);

  return unfolded;
}

test('generateIcsContent produces RFC 5545 output with CRLF, balanced components, VALARM, timestamps, and escaping', () => {
  const now = new Date('2026-12-03T12:00:00Z');
  const calendar = generateIcsContent(
    {
      origin: 'Bhandup, West; Gate\\1',
      destination: 'CSMT (Main)',
      date: '2026-12-03',
      departureTime: '08:30 AM',
      arrivalTime: '09:15 AM',
      summary: 'Commute: A, B; C\\D\nNext line',
      description: 'Line 1, comma; semi\\slash\r\nLine 2\nLine 3',
    },
    now,
  );

  const unfolded = assertValidRfc5545(calendar);
  assert.match(unfolded, /\r\nMETHOD:PUBLISH\r\n/);
  assert.match(unfolded, /\r\nSTATUS:CONFIRMED\r\n/);
  assert.match(unfolded, /\r\nUID:aura-commute-1796299200000@mumbai\.ai\r\n/);
  assert.match(unfolded, /\r\nDTSTAMP:20261203T120000Z\r\n/);
  assert.match(unfolded, /\r\nDTSTART;TZID=Asia\/Kolkata:20261203T083000\r\n/);
  assert.match(unfolded, /\r\nDTEND;TZID=Asia\/Kolkata:20261203T091500\r\n/);
  assert.ok(unfolded.includes('\r\nSUMMARY:Commute: A\\, B\\; C\\\\D\\nNext line\r\n'));
  assert.ok(unfolded.includes('\r\nDESCRIPTION:Line 1\\, comma\\; semi\\\\slash\\nLine 2\\nLine 3\r\n'));
  assert.ok(unfolded.includes('\r\nLOCATION:Bhandup\\, West\\; Gate\\\\1 to CSMT (Main)\\, Mumbai\r\n'));
  assert.ok(unfolded.includes('\r\nDESCRIPTION:Reminder: Commute departing in 15 minutes\r\n'));
});

test('generateIcsContent preserves Devanagari UTF-8 text and folds lines within 75 octets', () => {
  const summary = 'प्रवास: ठाणे ते दादर जलद लोकल, मार्ग क्र. १; माहिती\\तपासणी';
  const description = 'मुसळधार पावसामुळे मध्य रेल्वेची वाहतूक १५ मिनिटे उशिराने सुरू आहे.\nपर्यायी मार्ग: बेस्ट बस आणि ट्रान्स-हार्बर लाईन वापरा.';
  const calendar = generateIcsContent(
    {
      origin: 'ठाणे',
      destination: 'दादर',
      date: '2026-12-03',
      departureTime: '08:30 AM',
      arrivalTime: '09:15 AM',
      summary,
      description,
    },
    new Date('2026-12-03T02:00:00Z'),
  );

  assert.ok(calendar.includes('\r\n '), 'Expected Devanagari content lines to fold across multiple lines');
  const unfolded = assertValidRfc5545(calendar);
  assert.ok(!unfolded.includes('\uFFFD'), 'Unfolded ICS must not contain replacement characters');
  assert.ok(unfolded.includes('\r\nSUMMARY:प्रवास: ठाणे ते दादर जलद लोकल\\, मार्ग क्र. १\\; माहिती\\\\तपासणी\r\n'));
  assert.ok(
    unfolded.includes(
      '\r\nDESCRIPTION:मुसळधार पावसामुळे मध्य रेल्वेची वाहतूक १५ मिनिटे उशिराने सुरू आहे.\\nपर्यायी मार्ग: बेस्ट बस आणि ट्रान्स-हार्बर लाईन वापरा.\r\n',
    ),
  );
  assert.ok(unfolded.includes('\r\nLOCATION:ठाणे to दादर\\, Mumbai\r\n'));
});

test('createDepartureReminderIcs satisfies RFC 5545 escaping, VALARM, CRLF, and Devanagari folding', () => {
  const calendar = createDepartureReminderIcs({
    origin: 'ठाणे, पूर्व',
    destination: 'छत्रपती शिवाजी महाराज टर्मिनस',
    departureTime: '08:30 AM',
    recommendedWindow: { label: 'सर्वोत्तम वेळ; लोकल\\१', departureTime: '08:15 AM', arrivalTime: '09:00 AM' },
    disruptionReason: 'पाऊस, सिग्नल बिघाड; मार्ग\\बदल\r\nतात्पुरता विलंब\nकृपया लवकर निघा',
    eventDate: new Date('2026-12-03T02:00:00Z'), // 07:30 IST
  });

  const unfolded = assertValidRfc5545(calendar);
  assert.ok(!unfolded.includes('\uFFFD'), 'Unfolded ICS must not contain replacement characters');
  assert.match(unfolded, /\r\nDTSTAMP:20261203T020000Z\r\n/);
  assert.match(unfolded, /\r\nDTSTART;TZID=Asia\/Kolkata:20261203T081500\r\n/);
  assert.match(unfolded, /\r\nDTEND;TZID=Asia\/Kolkata:20261203T090000\r\n/);
  assert.ok(unfolded.includes('\r\nSUMMARY:Depart: ठाणे\\, पूर्व to छत्रपती शिवाजी महाराज टर्मिनस\r\n'));
  assert.ok(
    unfolded.includes(
      '\r\nDESCRIPTION:Recommended window: सर्वोत्तम वेळ\\; लोकल\\\\१ (08:15 AM)\\nSelected departure: 08:30 AM\\nDisruption: पाऊस\\, सिग्नल बिघाड\\; मार्ग\\\\बदल\\nतात्पुरता विलंब\\nकृपया लवकर निघा\r\n',
    ),
  );
  assert.ok(unfolded.includes('\r\nDESCRIPTION:Time to leave for your commute\r\n'));
});

test('createDepartureReminderIcs handles past-departure rollover, equal arrival fallback, and invalid clocks', () => {
  // 2026-12-18 23:50 IST -> 23:45 has already passed, so rolls to 2026-12-19; equal arrival falls back to 15m.
  const calendar = createDepartureReminderIcs({
    origin: 'Bhandup',
    destination: 'CSMT',
    departureTime: '11:45 PM',
    recommendedWindow: { label: 'Late', departureTime: '11:45 PM', arrivalTime: '11:45 PM' },
    eventDate: new Date('2026-12-18T18:20:00Z'),
  });
  const { dtStart, dtEnd } = extractTimestamps(calendar);
  assert.equal(dtStart, '20261219T234500');
  assert.equal(dtEnd, '20261220T000000');

  assert.throws(
    () =>
      createDepartureReminderIcs({
        origin: 'Bhandup',
        destination: 'CSMT',
        departureTime: '08:00 AM',
        recommendedWindow: { label: 'Bad', departureTime: '25:99' },
        eventDate: new Date('2026-12-18T02:00:00Z'),
      }),
    /clock/i,
  );
});
