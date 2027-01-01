import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateTransferBuffer } from '../src/engine/interchangeGraph';
import {
  analyzeTripTransfers,
  inferTripRoutePath,
  splitCrossCorridorTrip,
  type TripRoutePath,
} from '../src/engine/multiLegAnalyzer';
import { analyzeCommuteLocal } from '../src/services/commuteAnalyzer';

test('calculates base walking buffers for all supported interchange hubs', () => {
  const cases = [
    ['Dadar', 'Central', 'Western', 10],
    ['Kurla', 'Central', 'Harbour', 9],
    ['Thane', 'Central', 'Trans-Harbour', 8],
    ['Andheri', 'Western', 'Metro Line 1', 7],
    ['Ghatkopar', 'Central', 'Metro Line 1', 7],
    ['Wadala Road', 'Harbour', 'Monorail', 8],
  ] as const;

  for (const [hub, fromLine, toLine, baseMins] of cases) {
    const result = calculateTransferBuffer(
      hub,
      fromLine,
      toLine,
      'Low',
      'normal',
      '01:00 PM',
    );
    assert.equal(result.isSupported, true, hub);
    assert.equal(result.baseWalkingMins, baseMins, hub);
    assert.equal(result.totalMins, baseMins, hub);
    assert.ok(Number.isFinite(result.totalMins) && result.totalMins >= 0, hub);
  }
});

test('applies separate crowd, peak-hour, and weather adjustments', () => {
  const calculate = (
    crowdLevel: 'Low' | 'Moderate' | 'High',
    weatherMode: 'normal' | 'light_rain' | 'heavy_rain',
    departureTime: string,
  ) =>
    calculateTransferBuffer(
      'Dadar',
      'Central',
      'Western',
      crowdLevel,
      weatherMode,
      departureTime,
    );

  const offPeak = calculate('Low', 'normal', '01:00 PM');
  const moderate = calculate('Moderate', 'normal', '01:00 PM');
  const high = calculate('High', 'normal', '01:00 PM');
  const peak = calculate('Low', 'normal', '09:00 AM');
  const eveningPeak = calculate('Low', 'normal', '06:00 PM');
  const lightRain = calculate('Low', 'light_rain', '01:00 PM');
  const heavyRain = calculate('Low', 'heavy_rain', '01:00 PM');

  assert.equal(offPeak.totalMins, 10);
  assert.equal(moderate.totalMins, 11);
  assert.equal(moderate.crowdAdjustmentMins, 1);
  assert.equal(high.totalMins, 13);
  assert.equal(peak.peakAdjustmentMins, 2);
  assert.equal(peak.totalMins, 12);
  assert.equal(eveningPeak.peakAdjustmentMins, 2);
  assert.equal(eveningPeak.totalMins, 12);
  assert.equal(lightRain.totalMins, 11);
  assert.equal(heavyRain.totalMins, 12);
  assert.equal(heavyRain.weatherAdjustmentMins, 2);
});

test('returns a safe zero buffer for missing hubs or unsupported line pairs', () => {
  const missingHub = calculateTransferBuffer(
    'Unknown station',
    'Central',
    'Western',
    'High',
    'heavy_rain',
    '09:00 AM',
  );
  const unsupportedPair = calculateTransferBuffer(
    'Dadar',
    'Central',
    'Harbour',
    'High',
    'heavy_rain',
    '09:00 AM',
  );
  const missingLine = calculateTransferBuffer(
    'Dadar',
    null,
    'Western',
    'High',
    'heavy_rain',
    '09:00 AM',
  );
  const unsupportedLine = calculateTransferBuffer(
    'Dadar',
    'Central',
    'Unknown line',
    'High',
    'heavy_rain',
    '09:00 AM',
  );

  assert.equal(missingHub.isSupported, false);
  assert.equal(missingHub.totalMins, 0);
  assert.equal(unsupportedPair.isSupported, false);
  assert.equal(unsupportedPair.totalMins, 0);
  assert.equal(missingLine.isSupported, false);
  assert.equal(missingLine.totalMins, 0);
  assert.equal(unsupportedLine.isSupported, false);
  assert.equal(unsupportedLine.totalMins, 0);
  for (const result of [missingHub, unsupportedPair, missingLine, unsupportedLine]) {
    assert.ok(Number.isFinite(result.totalMins) && result.totalMins >= 0);
  }
});

test('sums structured transfer details across a two-interchange journey', () => {
  const plan = splitCrossCorridorTrip({
    origin: 'CSMT',
    destination: 'Andheri',
    fromCorridor: 'Harbour',
    toCorridor: 'Western',
    crowdLevel: 'Moderate',
    weatherMode: 'heavy_rain',
    departureTime: '09:00 AM',
  });

  assert.deepEqual(plan.transfers.map((hub) => hub.station), ['Kurla', 'Dadar']);
  assert.equal(plan.transferDetails.length, 2);
  assert.deepEqual(
    plan.transferDetails.map(({ fromLine, toLine }) => [fromLine, toLine]),
    [
      ['Harbour', 'Central'],
      ['Central', 'Western'],
    ],
  );
  assert.equal(plan.totalTransferBufferMins, 29);
  assert.equal(
    plan.totalTransferBufferMins,
    plan.transferDetails.reduce((sum, transfer) => sum + transfer.totalMins, 0),
  );
});

test('infers a selected journey transfer path and keeps same-corridor journeys unchanged', () => {
  const crossCorridor = analyzeTripTransfers({
    origin: 'Bhandup',
    destination: 'Andheri',
    crowdLevel: 'Low',
    weatherMode: 'normal',
    departureTime: '01:00 PM',
  });
  const sameCorridor = analyzeTripTransfers({
    origin: 'Bhandup',
    destination: 'Kurla',
    crowdLevel: 'Low',
    weatherMode: 'normal',
    departureTime: '01:00 PM',
  });
  const unknownStations = analyzeTripTransfers({
    origin: 'Unknown origin',
    destination: 'Unknown destination',
  });

  assert.equal(crossCorridor.isMultiCorridor, true);
  assert.deepEqual(crossCorridor.transfers.map((hub) => hub.station), ['Dadar']);
  assert.equal(crossCorridor.totalTransferBufferMins, 10);
  assert.equal(sameCorridor.isMultiCorridor, false);
  assert.equal(sameCorridor.totalTransferBufferMins, 0);
  assert.deepEqual(sameCorridor.transferDetails, []);
  assert.equal(unknownStations.isMultiCorridor, false);
  assert.equal(unknownStations.totalTransferBufferMins, 0);
});

test('uses an endpoint-bound selected route path and rejects stale route metadata', () => {
  const routePath: TripRoutePath = {
    origin: 'Bhandup',
    destination: 'Borivali',
    corridors: ['Central', 'Metro Line 1', 'Western'],
    hubs: ['Ghatkopar', 'Andheri'],
  };
  const selectedRoute = analyzeTripTransfers({
    origin: routePath.origin,
    destination: routePath.destination,
    routePath,
    crowdLevel: 'Low',
    weatherMode: 'normal',
    departureTime: '01:00 PM',
  });
  const inferredRoute = inferTripRoutePath(routePath.origin, routePath.destination);
  const staleRoute = analyzeTripTransfers({
    origin: 'Bhandup',
    destination: 'Andheri',
    routePath,
    crowdLevel: 'Low',
    weatherMode: 'normal',
    departureTime: '01:00 PM',
  });
  const invalidHubRoute = analyzeTripTransfers({
    origin: routePath.origin,
    destination: routePath.destination,
    routePath: { ...routePath, hubs: ['Unknown hub', 'Dadar'] },
    crowdLevel: 'Low',
    weatherMode: 'normal',
    departureTime: '01:00 PM',
  });
  const invalidOrderRoute = analyzeTripTransfers({
    origin: 'Bhandup',
    destination: 'Borivali',
    routePath: {
      origin: 'Bhandup',
      destination: 'Borivali',
      corridors: ['Central', 'Harbour', 'Central', 'Western'],
      hubs: ['Sandhurst Road', 'Kurla', 'Dadar'],
      provenance: 'confirmed',
    },
  });

  assert.deepEqual(inferredRoute, {
    origin: 'Bhandup',
    destination: 'Borivali',
    corridors: ['Central', 'Western'],
    hubs: ['Dadar'],
    provenance: 'inferred',
  });
  assert.deepEqual(
    selectedRoute.transferDetails.map((transfer) => transfer.hub),
    ['Ghatkopar', 'Andheri'],
  );
  assert.deepEqual(staleRoute.transferDetails.map((transfer) => transfer.hub), ['Dadar']);
  assert.deepEqual(
    invalidHubRoute.transferDetails.map((transfer) => transfer.hub),
    ['Dadar'],
  );
  assert.equal(selectedRoute.routeProvenance, 'inferred');
  assert.equal(invalidHubRoute.routeProvenance, 'inferred');
  assert.deepEqual(
    invalidOrderRoute.transferDetails.map((transfer) => transfer.hub),
    ['Dadar'],
  );
  assert.equal(invalidOrderRoute.routeProvenance, 'inferred');
});

test('chooses a route-specific hub when multiple interchanges connect the same corridors', () => {
  const nearSouthInterchange = inferTripRoutePath('Byculla', 'Wadala Road');
  const nearNorthInterchange = inferTripRoutePath('Bhandup', 'Chembur');

  assert.equal(nearSouthInterchange?.hubs[0], 'Sandhurst Road');
  assert.equal(nearNorthInterchange?.hubs[0], 'Kurla');
});

test('local Train schedule rows carry their route path into planner selection', () => {
  const result = analyzeCommuteLocal({
    origin: 'Bhandup',
    destination: 'Andheri',
    departure_time: '09:00 AM',
    buffer_minutes: 30,
    mode: 'Train',
    advisories_text: '',
  });
  const trainSchedules = result.schedules.filter((schedule) => schedule.mode === 'Train');

  assert.ok(trainSchedules.length > 0);
  for (const schedule of trainSchedules) {
    assert.deepEqual(schedule.routePath, {
      origin: 'Bhandup',
      destination: 'Andheri',
      corridors: ['Central', 'Western'],
      hubs: ['Dadar'],
      provenance: 'inferred',
    });
  }
});
