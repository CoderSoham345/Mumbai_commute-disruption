import test from 'node:test';
import assert from 'node:assert/strict';
import { serviceWindow } from '../src/engine/serviceWindow';
import { formatClock, parseClock } from '../src/services/commuteAnalyzer';

const train = { mode: 'Train', adjustedDurationMins: 45 } as const;
const direct = (time: string) => serviceWindow('Dadar', 'Bandra', parseClock(time)!, train);

test('uses IST boarding boundaries, including the last service and morning reopening', () => {
  assert.deepEqual(direct('23:44'), []);
  for (const time of ['23:45', '11:59 PM', '00:00', '12:30 AM']) {
    const [risk] = direct(time);
    assert.equal(risk.station, 'Dadar');
    assert.equal(risk.corridor, 'Western');
    assert.equal(risk.outside, false);
  }
  assert.equal(direct('00:31')[0].outside, true);
  assert.equal(direct('04:59')[0].outside, true);
  assert.deepEqual(direct('05:00'), []);
  assert.deepEqual(direct('12:00 PM'), []);
});

test('a walk at Dadar can miss the last train even if the traveller arrives before cutoff', () => {
  const risks = serviceWindow('Bhandup', 'Bandra', parseClock('23:40')!, {
    ...train, adjustedDurationMins: 65, stopByStop: [{ station: 'Dadar', timeOffsetMins: 41 }],
  });
  assert.deepEqual(risks, [{
    station: 'Dadar', corridor: 'Western', arrival: 1461, buffer: 10, ready: 1471, outside: true,
  }]);
  assert.equal(formatClock(risks[0].ready), '12:31 AM');
});

test('estimates a transfer before midnight and accounts for adjusted ride duration', () => {
  // Churchgate to Dadar and Dadar to Thane have different station counts.
  const departure = parseClock('23:10')!;
  assert.deepEqual(serviceWindow('Churchgate', 'Thane', departure, train), []);
  const [risk] = serviceWindow('Churchgate', 'Thane', departure, { ...train, adjustedDurationMins: 75 });
  assert.equal(risk.station, 'Dadar');
  assert.equal(risk.ready - risk.arrival, 10);
});

test('adds both walks exactly once across midnight', () => {
  const risks = serviceWindow('Bandra', 'Panvel', parseClock('23:40')!, {
    ...train, stopByStop: [{ station: 'Dadar', timeOffsetMins: 10 }, { station: 'Kurla', timeOffsetMins: 32 }],
  });
  assert.deepEqual(risks.map(r => [r.station, r.corridor, formatClock(r.ready), r.outside]), [
    ['Dadar', 'Central', '12:00 AM', false],
    ['Kurla', 'Harbour', '12:31 AM', true],
  ]);
});

test('uses direct shared lines and avoids non-rail warnings', () => {
  assert.deepEqual(serviceWindow('Thane', 'Vashi', 1420, train), []);
  assert.deepEqual(serviceWindow('Kurla', 'Panvel', 1420, train), []);
  assert.deepEqual(serviceWindow('Bandra', 'Panvel', 0, { ...train, mode: 'BEST' }), []);
  assert.deepEqual(serviceWindow('Bhandup Station (W)', 'Powai IIT Main Gate', 0, train), []);
  assert.deepEqual(serviceWindow('Dadar', 'Dadar', 0, train), []);
  assert.deepEqual(serviceWindow('Unknown', 'Dadar', 0, train), []);
});

test('a transfer before 00:30 that finishes exactly at the cutoff stays in the caution window', () => {
  const [risk] = serviceWindow('Bandra', 'Bhandup', parseClock('23:40')!, {
    ...train, stopByStop: [{ station: 'Dadar', timeOffsetMins: 40 }],
  });
  assert.equal(risk.ready, 1470);
  assert.equal(risk.outside, false);
  assert.equal(risk.corridor, 'Central');
});
