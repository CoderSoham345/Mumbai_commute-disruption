import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUPPORTED_LOCALES,
  resolveLocaleTag,
  formatLocalizedNumber,
  formatLocalizedTime,
  formatRelativeDuration,
} from '../src/utils/localeFormat';
import { formatCount } from '../src/utils/formatCount';
import { formatCommuteBrief } from '../src/utils/commuteBrief';
import { routeStatus } from '../src/utils/routeStatus';
import { formatStatusPing, SMS_LIMIT, UNICODE_SMS_LIMIT } from '../src/utils/statusPing';
import type { ScheduleRow } from '../src/types/commute';

const DEVANAGARI_DIGITS = /[\u0966-\u096F]/;

test('supported locales resolve to Latin-digit BCP 47 tags', () => {
  assert.deepEqual(SUPPORTED_LOCALES, ['en-IN', 'mr-IN', 'hi-IN']);
  for (const locale of SUPPORTED_LOCALES) {
    assert.equal(resolveLocaleTag(locale), `${locale}-u-nu-latn`);
  }
});

test('formats numbers with Indian grouping and Latin digits across all locales', () => {
  for (const locale of SUPPORTED_LOCALES) {
    const grouped = formatLocalizedNumber(123456, locale);
    assert.equal(grouped, '1,23,456');
    assert.ok(!DEVANAGARI_DIGITS.test(grouped));
    assert.equal(formatLocalizedNumber(0, locale), '0');
  }
  assert.equal(formatLocalizedNumber(NaN, 'mr-IN'), '');
  assert.equal(formatLocalizedNumber(Infinity, 'hi-IN'), '');
  assert.equal(formatLocalizedNumber(-Infinity, 'en-IN'), '');
});

test('formats morning, afternoon, evening, night, midnight, and noon across all locales', () => {
  // en-IN preserves canonical uppercase AM/PM format
  assert.equal(formatLocalizedTime('08:45 AM', 'en-IN'), '08:45 AM');
  assert.equal(formatLocalizedTime('02:30 PM', 'en-IN'), '02:30 PM');
  assert.equal(formatLocalizedTime('06:15 PM', 'en-IN'), '06:15 PM');
  assert.equal(formatLocalizedTime('11:00 PM', 'en-IN'), '11:00 PM');
  assert.equal(formatLocalizedTime('00:00', 'en-IN'), '12:00 AM');
  assert.equal(formatLocalizedTime('12:00', 'en-IN'), '12:00 PM');

  // mr-IN normalizes day periods to natural locative forms with Latin digits
  const mrMorning = formatLocalizedTime('08:45 AM', 'mr-IN');
  const mrAfternoon = formatLocalizedTime('02:30 PM', 'mr-IN');
  const mrEvening = formatLocalizedTime('06:15 PM', 'mr-IN');
  const mrNight = formatLocalizedTime('11:00 PM', 'mr-IN');
  const mrMidnight = formatLocalizedTime(0, 'mr-IN');
  const mrNoon = formatLocalizedTime(720, 'mr-IN');
  assert.match(mrMorning, /सकाळी/);
  assert.match(mrMorning, /8:45/);
  assert.match(mrAfternoon, /दुपारी/);
  assert.match(mrAfternoon, /2:30/);
  assert.match(mrEvening, /संध्याकाळी/);
  assert.match(mrEvening, /6:15/);
  assert.match(mrNight, /रात्री/);
  assert.match(mrNight, /11:00/);
  assert.match(mrMidnight, /रात्री/);
  assert.match(mrMidnight, /12:00/);
  assert.match(mrNoon, /12:00/);
  for (const value of [mrMorning, mrAfternoon, mrEvening, mrNight, mrMidnight, mrNoon]) {
    assert.ok(!DEVANAGARI_DIGITS.test(value), `expected Latin digits in ${value}`);
  }

  // hi-IN shows natural Hindi day periods with Latin digits
  const hiMorning = formatLocalizedTime('08:45 AM', 'hi-IN');
  const hiAfternoon = formatLocalizedTime('02:30 PM', 'hi-IN');
  const hiEvening = formatLocalizedTime('06:15 PM', 'hi-IN');
  const hiNight = formatLocalizedTime('11:00 PM', 'hi-IN');
  const hiMidnight = formatLocalizedTime(0, 'hi-IN');
  const hiNoon = formatLocalizedTime(720, 'hi-IN');
  assert.match(hiMorning, /सुबह/);
  assert.match(hiAfternoon, /दोपहर/);
  assert.match(hiEvening, /शाम/);
  assert.match(hiNight, /रात/);
  assert.match(hiMidnight, /रात/);
  assert.match(hiNoon, /दोपहर/);
  for (const value of [hiMorning, hiAfternoon, hiEvening, hiNight, hiMidnight, hiNoon]) {
    assert.ok(!DEVANAGARI_DIGITS.test(value), `expected Latin digits in ${value}`);
  }
});

test('handles numeric minute boundaries and invalid time inputs safely', () => {
  assert.equal(formatLocalizedTime(0, 'en-IN'), '12:00 AM');
  assert.equal(formatLocalizedTime(1439, 'en-IN'), '11:59 PM');
  assert.equal(formatLocalizedTime(-1, 'en-IN'), '');
  assert.equal(formatLocalizedTime(1440, 'en-IN'), '');
  assert.equal(formatLocalizedTime(NaN, 'mr-IN'), '');
  assert.equal(formatLocalizedTime(Infinity, 'hi-IN'), '');
  assert.equal(formatLocalizedTime('', 'en-IN'), '');
  assert.equal(formatLocalizedTime('invalid-time', 'mr-IN'), '');
  assert.equal(formatLocalizedTime('25:99', 'hi-IN'), '');
});

test('formats relative durations in past, future, and zero with Latin digits', () => {
  for (const locale of SUPPORTED_LOCALES) {
    const past = formatRelativeDuration(-20, locale);
    const future = formatRelativeDuration(20, locale);
    const now = formatRelativeDuration(0, locale);

    assert.ok(past.includes('20'), `expected 20 in ${past}`);
    assert.ok(future.includes('20'), `expected 20 in ${future}`);
    assert.ok(now.length > 0);
    assert.notEqual(past, future);
    assert.ok(!DEVANAGARI_DIGITS.test(past));
    assert.ok(!DEVANAGARI_DIGITS.test(future));
    assert.ok(!DEVANAGARI_DIGITS.test(now));
  }

  assert.match(formatRelativeDuration(20, 'en-IN'), /in 20 minutes/i);
  assert.match(formatRelativeDuration(-20, 'en-IN'), /20 minutes ago/i);
  assert.match(formatRelativeDuration(20, 'mr-IN'), /20/);
  assert.match(formatRelativeDuration(20, 'hi-IN'), /20/);
  assert.equal(formatRelativeDuration(NaN, 'en-IN'), '');
  assert.equal(formatRelativeDuration(Infinity, 'mr-IN'), '');
  assert.equal(formatRelativeDuration(-Infinity, 'hi-IN'), '');
});

test('existing formatters preserve default English output and accept optional locale', () => {
  assert.equal(formatCount(1, 'route', 'routes'), '1 route');
  assert.equal(formatCount(1234, 'departure', 'departures'), '1,234 departures');
  assert.equal(formatCount(123456, 'departure', 'departures', 'mr-IN'), '1,23,456 departures');

  const sampleSchedule: ScheduleRow = {
    id: 'train-1',
    mode: 'Train',
    lineOrRoute: 'Fast Local · 1',
    trainType: 'Fast',
    scheduledDeparture: '08:45 AM',
    adjustedDeparture: '08:45 AM',
    durationMins: 42,
    adjustedDurationMins: 42,
    status: 'Available',
    statusNote: 'Scheduled service',
    platformOrFrequency: 'Platform 1',
  };

  const enBrief = formatCommuteBrief(sampleSchedule, 'CSMT', 'Thane');
  assert.match(enBrief, /Departure: 08:45 AM/);
  assert.match(enBrief, /Estimated arrival: 09:27 AM/);

  const mrBrief = formatCommuteBrief(sampleSchedule, 'CSMT', 'Thane', 'mr-IN');
  assert.match(mrBrief, /Departure: सकाळी 8:45/);
  assert.match(mrBrief, /Estimated arrival: सकाळी 9:27/);

  assert.equal(
    routeStatus({
      reroutes: [{ travelTimeMins: 42 }],
      matchedAlerts: [{ corridor: 'Central', severity: 'Delay' }],
      estimatedDelay: '+15m',
      engineMode: 'Client Preview',
    }),
    '1 route found. Fastest takes 42 minutes. 1 disruption. Central: Delay. Estimated delay: +15m.',
  );

  const pingDetails = {
    origin: 'Bhandup',
    destination: 'CSMT',
    travelTime: '08:45 AM',
    verdict: 'MINOR DELAY',
    delay: '+10m',
    action: 'Proceed as planned.',
    departure: '06:15 PM',
    advisories: ['Sample notice'],
  };
  const enPing = formatStatusPing(pingDetails, 'whatsapp', 'casual');
  assert.match(enPing, /Bhandup → CSMT at 08:45 AM/);
  assert.match(enPing, /Departure: 06:15 PM/);

  const hiPing = formatStatusPing(pingDetails, 'whatsapp', 'casual', 'hi-IN');
  assert.match(hiPing, /सुबह 8:45/);
  assert.match(hiPing, /शाम 6:15/);
});

test('formatCount handles non-finite values safely without leaking NaN, Infinity, or dangling labels', () => {
  for (const invalid of [NaN, Infinity, -Infinity]) {
    assert.equal(formatCount(invalid, 'route', 'routes'), '');
    assert.equal(formatCount(invalid, 'route', 'routes', 'mr-IN'), '');
    assert.equal(formatCount(invalid, 'route', 'routes', 'hi-IN'), '');
  }
  assert.equal(formatCount(1, 'route', 'routes', 'hi-IN'), '1 route');
  assert.equal(formatCount(2, 'route', 'routes', 'hi-IN'), '2 routes');
});

test('SMS truncation uses 70-unit Unicode limit for mr-IN/hi-IN and keeps English GSM limit at 160', () => {
  const longDetails = {
    origin: 'Bhandup',
    destination: 'CSMT',
    travelTime: '08:45 AM',
    verdict: 'MINOR DELAY',
    delay: '+10m',
    action: 'Consider Fast Local or a BEST alternative. '.repeat(5),
    departure: '06:15 PM',
    advisories: ['Sample notice'],
  };

  const enSms = formatStatusPing(longDetails, 'sms', 'casual', 'en-IN');
  assert.ok(enSms.length <= SMS_LIMIT);
  assert.ok(enSms.length > UNICODE_SMS_LIMIT);
  assert.ok(enSms.endsWith('...'));

  for (const locale of ['mr-IN', 'hi-IN'] as const) {
    const localizedSms = formatStatusPing(longDetails, 'sms', 'casual', locale);
    assert.ok(
      localizedSms.length <= UNICODE_SMS_LIMIT,
      `expected ${locale} SMS <= ${UNICODE_SMS_LIMIT} units, got ${localizedSms.length}`,
    );
    assert.ok(localizedSms.endsWith('...'));
    assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(localizedSms));
  }

  // Exact 70-unit Unicode SMS stays untouched; 71-unit emoji boundary truncates without splitting surrogate pair.
  const unicodeBase = {
    origin: 'A',
    destination: 'B',
    travelTime: '08:45 AM',
    verdict: 'OK',
    delay: '0m',
    advisories: [],
  };
  const hiPrefixLen = formatStatusPing({ ...unicodeBase, action: '' }, 'sms', 'casual', 'hi-IN').length;
  const exact70Hi = formatStatusPing(
    { ...unicodeBase, action: 'a'.repeat(UNICODE_SMS_LIMIT - hiPrefixLen - 1) },
    'sms',
    'casual',
    'hi-IN',
  );
  assert.equal(exact70Hi.length, UNICODE_SMS_LIMIT);
  assert.ok(!exact70Hi.endsWith('...'));

  // Place supplementary-plane emoji straddling the 67-unit truncation budget.
  const emojiBoundaryHi = formatStatusPing(
    { ...unicodeBase, action: 'a'.repeat(Math.max(0, UNICODE_SMS_LIMIT - hiPrefixLen - 5)) + '🚆🚆🚆' },
    'sms',
    'casual',
    'hi-IN',
  );
  assert.ok(emojiBoundaryHi.length <= UNICODE_SMS_LIMIT);
  assert.ok(emojiBoundaryHi.endsWith('...'));
  assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(emojiBoundaryHi));

  // English ASCII exact 160-character boundary stays untouched; 161 truncates to <= 160 with ellipsis.
  const enPrefixLen = formatStatusPing({ ...unicodeBase, action: '' }, 'sms', 'casual', 'en-IN').length;
  const exact160En = formatStatusPing(
    { ...unicodeBase, action: 'x'.repeat(SMS_LIMIT - enPrefixLen - 1) },
    'sms',
    'casual',
    'en-IN',
  );
  assert.equal(exact160En.length, SMS_LIMIT);
  assert.ok(!exact160En.endsWith('...'));

  const over160En = formatStatusPing(
    { ...unicodeBase, action: 'x'.repeat(SMS_LIMIT - enPrefixLen) },
    'sms',
    'casual',
    'en-IN',
  );
  assert.equal(over160En.length, SMS_LIMIT);
  assert.ok(over160En.endsWith('...'));
});
