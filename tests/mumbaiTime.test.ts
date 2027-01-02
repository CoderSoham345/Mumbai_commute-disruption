import test from 'node:test';
import assert from 'node:assert/strict';
import {
  currentMumbaiClock,
  getMumbaiClock,
  isPastMumbaiDeparture,
  mumbaiDateOffset,
} from '../src/utils/mumbaiTime';

test('uses Asia/Kolkata wall clock independent of host timezone', () => {
  const now = new Date('2026-12-03T05:00:00Z'); // 10:30 AM IST
  for (const zone of ['UTC', 'Asia/Kolkata', 'America/New_York']) {
    const previous = process.env.TZ;
    try {
      process.env.TZ = zone;
      assert.deepEqual(getMumbaiClock(now), {
        date: '2026-12-03',
        minutes: 10 * 60 + 30,
        clock: '10:30 AM',
      });
      assert.equal(currentMumbaiClock(now), '10:30 AM');
    } finally {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    }
  }
});

test('detects past Mumbai departures by minute and respects an explicit future date', () => {
  const now = new Date('2026-12-03T05:00:00Z'); // 10:30 AM IST
  assert.equal(isPastMumbaiDeparture('07:00 AM', null, now), true);
  assert.equal(isPastMumbaiDeparture('10:29 AM', null, now), true);
  assert.equal(isPastMumbaiDeparture('10:30 AM', null, now), false);
  assert.equal(isPastMumbaiDeparture('10:31 AM', null, now), false);
  assert.equal(isPastMumbaiDeparture('invalid', null, now), false);
  assert.equal(isPastMumbaiDeparture('07:00 AM', '2026-12-04', now), false);
});

test('computes tomorrow in Mumbai across day, month, year and leap-day boundaries', () => {
  assert.equal(mumbaiDateOffset(new Date('2026-12-03T05:00:00Z'), 1), '2026-12-04');
  assert.equal(mumbaiDateOffset(new Date('2026-12-31T18:20:00Z'), 0), '2026-12-31'); // 23:50 IST
  assert.equal(mumbaiDateOffset(new Date('2026-12-31T18:20:00Z'), 1), '2027-01-01');
  assert.equal(mumbaiDateOffset(new Date('2028-02-28T18:20:00Z'), 0), '2028-02-28');
  assert.equal(mumbaiDateOffset(new Date('2028-02-28T18:20:00Z'), 1), '2028-02-29');
  assert.equal(mumbaiDateOffset(new Date('2028-02-29T18:20:00Z'), 1), '2028-03-01');
});
