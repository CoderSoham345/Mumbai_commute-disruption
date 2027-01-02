import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeClockInput } from '../src/utils/timeParser.js';

const valid: [string, string][] = [
  ['12:00 AM', '12:00 AM'],
  ['12:00 PM', '12:00 PM'],
  ['12:59 am', '12:59 AM'],
  ['12:59 pm', '12:59 PM'],
  ['8:05 AM', '08:05 AM'],
  ['9:30 pm', '09:30 PM'],
  ['1:00 pM', '01:00 PM'],
  ['11:59 AM', '11:59 AM'],
  ['11:59 PM', '11:59 PM'],
  ['  8:05 am  ', '08:05 AM'],
  ['\t12:00 PM\n', '12:00 PM'],
  ['8:05am', '08:05 AM'],
  ['00:00', '12:00 AM'],
  ['00:15', '12:15 AM'],
  ['11:59', '11:59 AM'],
  ['12:00', '12:00 PM'],
  ['14:30', '02:30 PM'],
  ['23:59', '11:59 PM'],
  ['  9:05  ', '09:05 AM'],
];

for (const [input, expected] of valid) {
  test(`normalizes ${JSON.stringify(input)} to ${expected}`, () => {
    assert.equal(normalizeClockInput(input), expected);
  });
}

const invalid = [
  '', '   ', '25:00', '24:00', '13:45 PM', '00:15 AM', '0:00 PM',
  '12:60 AM', '09:75', '8:5 AM', '8', 'noon', '08:05 XM',
  '08:05 AM extra', '08:05:00', '-1:00', '12:00 AM PM',
];

for (const input of invalid) {
  test(`rejects invalid clock ${JSON.stringify(input)}`, () => {
    assert.equal(normalizeClockInput(input), null);
  });
}

test('rejects non-string values received at runtime', () => {
  for (const input of [null, undefined, 805, {}, []]) {
    assert.equal(normalizeClockInput(input as unknown as string), null);
  }
});

test('normalizes every minute of a 24-hour day consistently with 12-hour input', () => {
  for (let hour = 0; hour < 24; hour++) {
    for (let minute = 0; minute < 60; minute++) {
      const mm = String(minute).padStart(2, '0');
      const hh = String(hour).padStart(2, '0');
      const h12 = String(hour % 12 || 12).padStart(2, '0');
      const period = hour < 12 ? 'AM' : 'PM';
      const expected = `${h12}:${mm} ${period}`;
      assert.equal(normalizeClockInput(`${hh}:${mm}`), expected);
      assert.equal(normalizeClockInput(`${hour % 12 || 12}:${mm} ${period}`), expected);
    }
  }
});
