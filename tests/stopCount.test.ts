import test from 'node:test';
import assert from 'node:assert/strict';
import { countIntermediateStops } from '../src/utils/stopCount';
import type { ScheduleRow } from '../src/types/commute';

const train = (
  trainType: ScheduleRow['trainType'],
  overrides: Partial<ScheduleRow> = {},
): ScheduleRow => ({
  id: `train-${String(trainType)}`,
  mode: 'Train',
  lineOrRoute: `${trainType ?? 'Local'} Local`,
  trainType,
  scheduledDeparture: '09:00 AM',
  adjustedDeparture: '09:00 AM',
  durationMins: 45,
  adjustedDurationMins: 45,
  status: 'Available',
  statusNote: 'Scheduled service',
  platformOrFrequency: 'Platform 1',
  ...overrides,
});

test('counts intermediate stops for fast and slow locals in both directions', () => {
  const fast = train('Fast');
  const slow = train('Slow');

  assert.equal(countIntermediateStops(slow, 'Bhandup', 'CSMT'), 14);
  assert.equal(countIntermediateStops(fast, 'Bhandup', 'CSMT'), 5);
  assert.equal(countIntermediateStops(slow, 'CSMT', 'Bhandup'), 14);
  assert.equal(countIntermediateStops(fast, 'CSMT', 'Bhandup'), 5);
});

test('counts each leg and the transfer hub once for cross-corridor trips', () => {
  const fast = train('Fast');
  const slow = train('Slow');

  assert.equal(countIntermediateStops(slow, 'Bhandup', 'Andheri'), 14);
  assert.equal(countIntermediateStops(fast, 'Bhandup', 'Andheri'), 5);
  assert.equal(countIntermediateStops(fast, 'Andheri', 'Bhandup'), 5);
});

test('does not apply fast-stop filtering on corridors without fast tracks', () => {
  const fast = train('Fast');

  assert.equal(countIntermediateStops(fast, 'Chembur', 'Panvel'), 11);
});

test('uses an actual multi-stop stopByStop list when provided', () => {
  const fast = train('Fast', {
    stopByStop: [
      { station: 'Bhandup', timeOffsetMins: 0 },
      { station: 'Kurla', timeOffsetMins: 10 },
      { station: 'Dadar', timeOffsetMins: 20 },
      { station: 'CSMT', timeOffsetMins: 40 },
    ],
  });

  assert.equal(countIntermediateStops(fast, 'Bhandup', 'CSMT'), 2);
});

test('falls back to topology for the minimal two-stop fallback train card', () => {
  const fallback = train(undefined, {
    lineOrRoute: 'Fast Local (CSMT Fast)',
    stopByStop: [
      { station: 'Bhandup', timeOffsetMins: 0 },
      { station: 'CSMT', timeOffsetMins: 42 },
    ],
  });

  assert.equal(countIntermediateStops(fallback, 'Bhandup', 'CSMT'), 5);
});

test('counts BEST bus stops from stopByStop, including reverse direction', () => {
  const bus: ScheduleRow = {
    ...train(undefined),
    id: 'best-398',
    mode: 'BEST',
    lineOrRoute: '398 Ltd (Bhandup Station W to Powai IIT)',
    platformOrFrequency: 'Every 12 mins',
    stopByStop: [
      { station: 'Bhandup Station (W)', timeOffsetMins: 0 },
      { station: 'Kanjurmarg', timeOffsetMins: 10 },
      { station: 'Powai IIT Main Gate', timeOffsetMins: 20 },
      { station: 'Hiranandani', timeOffsetMins: 30 },
    ],
  };

  assert.equal(countIntermediateStops(bus, 'Bhandup Station (W)', 'Hiranandani'), 2);
  assert.equal(countIntermediateStops(bus, 'Hiranandani', 'Bhandup Station (W)'), 2);
  assert.equal(countIntermediateStops(bus, 'Hiranandani', 'Powai IIT Main Gate'), 0);
  assert.equal(countIntermediateStops(bus, 'Hiranandani', 'Kanjurmarg'), 1);
  assert.equal(countIntermediateStops(bus, 'CSMT', 'Hiranandani'), null);
});

test('returns null when stations or corridor data cannot be resolved', () => {
  const slow = train('Slow');

  assert.equal(countIntermediateStops(slow, 'Unknown Station', 'CSMT'), null);
  assert.equal(countIntermediateStops(slow, 'Bhandup', 'Unknown Station'), null);
  assert.equal(countIntermediateStops(slow, 'Bhandup', 'Bhandup'), null);
});
