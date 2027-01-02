import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateCrowdComfort, estimateCrowdTrend, inferRailDirection } from '../src/utils/crowdComfort';
import type { ScheduleRow } from '../src/types/commute';

const train = (
  adjustedDeparture: string,
  trainType: ScheduleRow['trainType'] = 'Fast',
): Pick<ScheduleRow, 'mode' | 'adjustedDeparture' | 'trainType'> => ({
  mode: 'Train',
  adjustedDeparture,
  trainType,
});

test('inferRailDirection resolves unambiguous Central, Western, and Harbour corridors', () => {
  assert.equal(inferRailDirection('Bhandup', 'CSMT'), 'inbound');
  assert.equal(inferRailDirection('CSMT', 'Bhandup'), 'outbound');
  assert.equal(inferRailDirection('Dadar', 'Churchgate'), 'inbound');
  assert.equal(inferRailDirection('Churchgate', 'Andheri'), 'outbound');
  assert.equal(inferRailDirection('Panvel', 'Vashi'), 'inbound');
  assert.equal(inferRailDirection('Vashi', 'Panvel'), 'outbound');
});

test('inferRailDirection returns unknown for ambiguous, identical, or non-rail stations', () => {
  // CSMT and Kurla both lie on Central Line and Harbour Line.
  assert.equal(inferRailDirection('CSMT', 'Kurla'), 'unknown');
  assert.equal(inferRailDirection('Bhandup', 'Bhandup'), 'unknown');
  assert.equal(inferRailDirection('Powai IIT Main Gate', 'CSMT'), 'unknown');
  assert.equal(inferRailDirection('Unknown', 'CSMT'), 'unknown');
});

test('morning peak inbound route scores High Crowd for all train types', () => {
  for (const trainType of ['Slow', 'Fast', 'Semi-Fast', 'AC Local', undefined] as const) {
    const estimate = estimateCrowdComfort(train('08:45 AM', trainType), 'Bhandup', 'CSMT');
    assert.equal(estimate?.label, 'High Crowd', String(trainType));
    assert.equal(estimate?.direction, 'inbound');
    if (trainType) assert.ok(estimate?.reason.includes(trainType), trainType);
  }
});

test('morning peak outbound route scores lower than inbound (Moderate Crowd)', () => {
  const estimate = estimateCrowdComfort(train('08:45 AM', 'Fast'), 'CSMT', 'Bhandup');
  assert.equal(estimate?.label, 'Moderate Crowd');
  assert.equal(estimate?.direction, 'outbound');
});

test('evening peak outbound route scores High Crowd for all train types', () => {
  for (const trainType of ['Slow', 'Fast', 'Semi-Fast', 'AC Local', undefined] as const) {
    const estimate = estimateCrowdComfort(train('06:15 PM', trainType), 'CSMT', 'Bhandup');
    assert.equal(estimate?.label, 'High Crowd', String(trainType));
    assert.equal(estimate?.direction, 'outbound');
    if (trainType) assert.ok(estimate?.reason.includes(trainType), trainType);
  }
});

test('evening peak inbound route scores lower than outbound (Moderate Crowd)', () => {
  const estimate = estimateCrowdComfort(train('06:15 PM', 'Fast'), 'Bhandup', 'CSMT');
  assert.equal(estimate?.label, 'Moderate Crowd');
  assert.equal(estimate?.direction, 'inbound');
});

test('departures outside peak windows score Low Crowd and peak boundaries are inclusive', () => {
  for (const offPeak of ['07:59 AM', '11:01 AM', '12:30 PM', '05:29 PM', '09:01 PM']) {
    assert.equal(estimateCrowdComfort(train(offPeak, 'Fast'), 'Bhandup', 'CSMT')?.label, 'Low Crowd', offPeak);
  }
  for (const morningBoundary of ['08:00 AM', '11:00 AM']) {
    assert.equal(estimateCrowdComfort(train(morningBoundary, 'Fast'), 'Bhandup', 'CSMT')?.label, 'High Crowd', morningBoundary);
  }
  for (const eveningBoundary of ['05:30 PM', '09:00 PM']) {
    assert.equal(estimateCrowdComfort(train(eveningBoundary, 'Fast'), 'CSMT', 'Bhandup')?.label, 'High Crowd', eveningBoundary);
  }
});

test('all train types receive identical crowd levels for equivalent time and direction', () => {
  const types = ['Slow', 'Fast', 'Semi-Fast', 'AC Local', undefined] as const;
  for (const [time, origin, destination, expected] of [
    ['08:45 AM', 'Bhandup', 'CSMT', 'High Crowd'],
    ['08:45 AM', 'CSMT', 'Bhandup', 'Moderate Crowd'],
    ['06:15 PM', 'CSMT', 'Bhandup', 'High Crowd'],
    ['06:15 PM', 'Bhandup', 'CSMT', 'Moderate Crowd'],
    ['12:30 PM', 'Bhandup', 'CSMT', 'Low Crowd'],
    ['08:45 AM', 'CSMT', 'Kurla', 'Moderate Crowd'],
  ] as const) {
    for (const trainType of types) {
      const estimate = estimateCrowdComfort(train(time, trainType), origin, destination);
      assert.equal(estimate?.label, expected, `${time} ${origin}->${destination} ${String(trainType)}`);
      if (trainType) assert.ok(estimate?.reason.includes(trainType));
    }
  }
});

test('invalid departure times return a neutral Moderate Crowd estimate', () => {
  const bad = estimateCrowdComfort(train('not-a-time', 'Fast'), 'Bhandup', 'CSMT');
  const empty = estimateCrowdComfort(train('', 'Slow'), 'Bhandup', 'CSMT');
  assert.equal(bad?.label, 'Moderate Crowd');
  assert.equal(empty?.label, 'Moderate Crowd');
});

test('ambiguous or unknown direction during peak hours returns a neutral Moderate Crowd estimate', () => {
  const ambiguous = estimateCrowdComfort(train('08:45 AM', 'Fast'), 'CSMT', 'Kurla');
  const unknown = estimateCrowdComfort(train('06:15 PM', 'Slow'), 'Nowhere', 'CSMT');
  assert.equal(ambiguous?.direction, 'unknown');
  assert.equal(ambiguous?.label, 'Moderate Crowd');
  assert.equal(unknown?.direction, 'unknown');
  assert.equal(unknown?.label, 'Moderate Crowd');
});

test('BEST bus services are excluded from the local-train crowd heuristic', () => {
  const bus: Pick<ScheduleRow, 'mode' | 'adjustedDeparture' | 'trainType'> = {
    mode: 'BEST',
    adjustedDeparture: '08:45 AM',
    trainType: undefined,
  };
  assert.equal(estimateCrowdComfort(bus, 'Bhandup', 'CSMT'), null);
});

test('weekend caps peak-direction trains at Moderate Crowd, while the default day stays High', () => {
  const weekend = estimateCrowdComfort(train('08:45 AM'), 'Bhandup', 'CSMT', 'weekend');
  assert.equal(weekend?.level, 'Moderate');
  assert.equal(weekend?.label, 'Moderate Crowd');
  assert.match(weekend!.reason, /weekend & holiday estimate/i);

  assert.equal(estimateCrowdComfort(train('08:45 AM'), 'Bhandup', 'CSMT')?.level, 'High');
});

test('weekend off-peak trains stay Low Crowd', () => {
  assert.equal(estimateCrowdComfort(train('12:30 PM'), 'Bhandup', 'CSMT', 'weekend')?.level, 'Low');
});

test('weekend caps the crowd trend at Moderate too', () => {
  assert.deepEqual(estimateCrowdTrend(train('07:45 AM'), 'Bhandup', 'CSMT'), ['Low', 'Low', 'High']);
  assert.deepEqual(estimateCrowdTrend(train('07:45 AM'), 'Bhandup', 'CSMT', 'weekend'), ['Low', 'Low', 'Moderate']);
});
