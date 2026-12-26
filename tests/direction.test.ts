import test from 'node:test';
import assert from 'node:assert/strict';
import { computeJourneyDirection } from '../src/utils/direction';

test('computes UP (southbound) direction for forward rail journeys', () => {
  const western = computeJourneyDirection('Virar', 'Churchgate');
  assert.equal(western.code, 'UP');
  assert.equal(western.corridor, 'Western Line');
  assert.equal(western.boundToward, 'Churchgate');
  assert.equal(western.label, 'Churchgate-bound (UP)');

  const central = computeJourneyDirection('Kalyan', 'CSMT');
  assert.equal(central.code, 'UP');
  assert.equal(central.corridor, 'Central Line');
  assert.equal(central.boundToward, 'CSMT');
  assert.equal(central.label, 'CSMT-bound (UP)');

  const harbour = computeJourneyDirection('Panvel', 'CSMT');
  assert.equal(harbour.code, 'UP');
  assert.equal(harbour.corridor, 'Harbour Line');
  assert.equal(harbour.boundToward, 'CSMT');
  assert.equal(harbour.label, 'CSMT-bound (UP)');
});

test('immediately inverts direction to DOWN when origin and destination are swapped', () => {
  const westernBefore = computeJourneyDirection('Virar', 'Churchgate');
  const westernSwapped = computeJourneyDirection('Churchgate', 'Virar');
  assert.equal(westernBefore.code, 'UP');
  assert.equal(westernSwapped.code, 'DOWN');
  assert.equal(westernSwapped.corridor, 'Western Line');
  assert.equal(westernSwapped.boundToward, 'Virar');
  assert.equal(westernSwapped.label, 'Virar-bound (DOWN)');

  const centralBefore = computeJourneyDirection('Kalyan', 'CSMT');
  const centralSwapped = computeJourneyDirection('CSMT', 'Kalyan');
  assert.equal(centralBefore.code, 'UP');
  assert.equal(centralSwapped.code, 'DOWN');
  assert.equal(centralSwapped.corridor, 'Central Line');
  assert.equal(centralSwapped.boundToward, 'Kalyan');
  assert.equal(centralSwapped.label, 'Kalyan-bound (DOWN)');

  const midLine = computeJourneyDirection('Bhandup', 'Dadar');
  const midLineSwapped = computeJourneyDirection('Dadar', 'Bhandup');
  assert.equal(midLine.label, 'CSMT-bound (UP)');
  assert.equal(midLineSwapped.label, 'Kalyan-bound (DOWN)');
});

test('handles same-station, cross-corridor, BEST bus, and empty edge cases', () => {
  const same = computeJourneyDirection('Dadar', 'Dadar');
  assert.equal(same.code, 'SAME_STATION');
  assert.equal(same.corridor, null);

  const cross = computeJourneyDirection('Andheri', 'Kurla');
  assert.equal(cross.code, 'CROSS_CORRIDOR');
  assert.equal(cross.boundToward, 'Kurla');
  assert.equal(cross.label, 'Interchange: Andheri → Kurla');

  const crossSwapped = computeJourneyDirection('Kurla', 'Andheri');
  assert.equal(crossSwapped.code, 'CROSS_CORRIDOR');
  assert.equal(crossSwapped.boundToward, 'Andheri');
  assert.equal(crossSwapped.label, 'Interchange: Kurla → Andheri');

  const best = computeJourneyDirection('Bhandup Station (W)', 'Powai IIT Main Gate');
  assert.equal(best.code, 'BUS');
  assert.equal(best.label, 'Powai IIT Main Gate-bound (BEST)');

  const empty = computeJourneyDirection('', 'CSMT');
  assert.equal(empty.code, 'UNKNOWN');
});
