import test from 'node:test';
import assert from 'node:assert/strict';
import { CORRIDOR_STATIONS } from '../src/data/mumbaiTransitData';
import { NEARBY_STATIONS_MAP } from '../src/data/nearbyStations';
import {
  getCriticalStationStatus,
  getNearbyAlternatives,
  getTripNearbyAlternatives,
} from '../src/utils/nearbyStations';
import type { AdvisoryItem } from '../src/types/commute';

const ALL_CANONICAL_STATIONS = new Set<string>(
  Object.values(CORRIDOR_STATIONS).flat().map((name) => name.toLowerCase()),
);

function makeAdvisory(overrides: Partial<AdvisoryItem>): AdvisoryItem {
  return {
    id: 'adv-1',
    rawText: '',
    corridor: 'Central',
    severity: 'Block',
    affectedSegment: { from: 'Kurla', to: 'Sion' },
    timeWindow: { start: '08:00', end: '11:00', isSpecified: true },
    summary: 'Service suspended between Kurla and Sion',
    ...overrides,
  };
}

test('all curated nearby station keys and options use canonical station names', () => {
  for (const [hubKey, options] of Object.entries(NEARBY_STATIONS_MAP)) {
    assert.ok(ALL_CANONICAL_STATIONS.has(hubKey), `Unknown hub key: ${hubKey}`);
    assert.ok(options.length >= 2, `Expected at least 2 nearby options for ${hubKey}`);
    for (const option of options) {
      assert.ok(
        ALL_CANONICAL_STATIONS.has(option.station.toLowerCase()),
        `Unknown nearby station "${option.station}" under hub "${hubKey}"`,
      );
      assert.notEqual(option.station.toLowerCase(), hubKey, `Hub "${hubKey}" must not suggest itself`);
      assert.ok(option.approxKm > 0, `approxKm must be positive for ${option.station}`);
    }
  }
});

test('triggers critical status for Sion/Kurla only in heavy rain unless a Block/Cancellation advisory applies', () => {
  assert.equal(getCriticalStationStatus('Kurla', { weatherMode: 'normal' }), null);
  assert.equal(getCriticalStationStatus('Kurla', { weatherMode: 'light_rain' }), null);
  assert.equal(getCriticalStationStatus('Kurla', { weatherMode: 'heavy_rain' })?.source, 'waterlogging');
  assert.equal(getCriticalStationStatus('Sion', { weatherMode: 'heavy_rain' })?.source, 'waterlogging');

  // Non-critical delay advisory does not trigger the blocked-hub suggester
  assert.equal(
    getCriticalStationStatus('Dadar', {
      weatherMode: 'normal',
      matchedAlerts: [makeAdvisory({ severity: 'Delay', affectedSegment: { from: 'Dadar', to: 'Parel' }, summary: 'Minor delay at Dadar' })],
    }),
    null,
  );

  // Block advisory triggers even in normal weather
  const blocked = getCriticalStationStatus('Dadar', {
    weatherMode: 'normal',
    matchedAlerts: [makeAdvisory({ severity: 'Block', affectedSegment: { from: 'Dadar', to: 'Parel' }, summary: 'Track block at Dadar' })],
  });
  assert.equal(blocked?.source, 'advisory');
  assert.equal(blocked?.reason, 'Track block at Dadar');
});

test('excludes the opposite endpoint and prioritizes non-disrupted nearby stations', () => {
  const alerts = [
    makeAdvisory({ severity: 'Block', affectedSegment: { from: 'Chunabhatti', to: 'Kurla' }, summary: 'Chunabhatti flooded' }),
  ];
  const alts = getNearbyAlternatives('Kurla', {
    weatherMode: 'heavy_rain',
    matchedAlerts: alerts,
    excludeStation: 'Vidyavihar',
    limit: 3,
  });

  assert.equal(alts.some((a) => a.station === 'Vidyavihar'), false);
  // Clear alternatives (Ghatkopar, Tilak Nagar) must appear ahead of disrupted Chunabhatti
  assert.deepEqual(alts.map((a) => a.station), ['Ghatkopar', 'Tilak Nagar', 'Chunabhatti']);
});

test('builds origin and destination suggestion groups independently when hubs are critically disrupted', () => {
  const groups = getTripNearbyAlternatives({
    origin: 'Kurla',
    destination: 'Sion',
    weatherMode: 'heavy_rain',
    matchedAlerts: [],
    limit: 3,
  });

  assert.equal(groups.length, 2);
  assert.equal(groups[0].role, 'origin');
  assert.equal(groups[0].station, 'Kurla');
  assert.equal(groups[0].alternatives.some((a) => a.station === 'Sion'), false);

  assert.equal(groups[1].role, 'destination');
  assert.equal(groups[1].station, 'Sion');
  assert.equal(groups[1].alternatives.some((a) => a.station === 'Kurla'), false);
});

test('returns no groups when neither endpoint is critically disrupted', () => {
  const groups = getTripNearbyAlternatives({
    origin: 'Thane',
    destination: 'CSMT',
    weatherMode: 'heavy_rain',
    matchedAlerts: [],
  });
  assert.deepEqual(groups, []);
});
