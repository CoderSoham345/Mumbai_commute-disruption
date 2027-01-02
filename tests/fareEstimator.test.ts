import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateFares, estimateCorridorDistanceKm } from '../src/utils/fareEstimator';

test('estimates distance and fares for same-corridor stations', () => {
  const km = estimateCorridorDistanceKm('CSMT', 'Thane');
  assert.ok(km !== null && km > 0);

  const fare = estimateFares('CSMT', 'Thane');
  assert.equal(fare.distanceKm, Math.round(km!));
  // CSMT-Thane is a long Central-line trip (~15 stations * 2.2km = ~33km)
  assert.ok(fare.secondClass >= 15);
  assert.ok(fare.firstClass >= 105);
  assert.ok(fare.acLocal >= 85);
  assert.equal(fare.bestBus, 20);
  assert.ok(fare.monthlySecondClass > fare.secondClass);
  assert.ok(fare.monthlyFirstClass > fare.firstClass);
});

test('returns zero distance for same station and keeps fares deterministic', () => {
  const fare = estimateFares('Dadar', 'Dadar');
  assert.equal(fare.distanceKm, 0);
  assert.equal(fare.distanceLabel, '~0 km');
  assert.equal(fare.secondClass, 5);
  assert.equal(fare.firstClass, 50);
  assert.equal(fare.acLocal, 35);
});

test('falls back gracefully for unknown stations', () => {
  const fare = estimateFares('Unknown Station A', 'Unknown Station B');
  assert.equal(fare.distanceKm, null);
  assert.equal(fare.distanceLabel, 'distance unavailable');
  assert.ok(fare.secondClass > 0);
  assert.ok(fare.firstClass > 0);
  assert.ok(fare.acLocal > 0);
  assert.ok(fare.bestBus > 0);
});

test('fare tiers increase with distance', () => {
  const shortTrip = estimateFares('CSMT', 'Byculla');
  const longTrip = estimateFares('CSMT', 'Kalyan');
  assert.ok(longTrip.secondClass >= shortTrip.secondClass);
  assert.ok(longTrip.firstClass >= shortTrip.firstClass);
  assert.ok(longTrip.acLocal >= shortTrip.acLocal);
  assert.ok(longTrip.monthlySecondClass >= shortTrip.monthlySecondClass);
});
