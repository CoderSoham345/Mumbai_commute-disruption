import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCommuteLocal } from '../src/services/commuteAnalyzer';

test('the matched badge and map count a shared rail and bus incident once', () => {
  const trip = {
    origin: 'Bhandup', destination: 'CSMT', departure_time: '09:00 AM',
    advisories_text: '[Central Line] Delay at Kurla.\n---\n[BEST Bus] Delay at Kurla.',
  };
  const combined = analyzeCommuteLocal(trip);
  assert.equal(combined.matchedCount, 1);
  assert.equal(combined.matchedCount, combined.matchedAlerts.length);
  assert.equal(combined.mapAlerts.length, 1);
  assert.equal(combined.filteredCount, 0);
  const bus = analyzeCommuteLocal({ ...trip, mode: 'BEST' });
  assert.equal(bus.matchedAlerts[0].corridor, 'BEST');
  assert.equal(bus.filteredCount, 1);
});
