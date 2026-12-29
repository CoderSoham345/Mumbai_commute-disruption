/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCommuteLocal } from '../src/services/commuteAnalyzer';

/**
 * Corridor matching: an advisory for a line the trip does not use must be
 * filtered out, and an advisory for a line it does use must be kept.
 */

const base = { departure_time: '12:30 PM', buffer_minutes: 30, mode: 'All' as const };

const central = '[Central Line] Mega block between Matunga and Mulund from 11:05 AM to 03:55 PM.';
const western = '[Western Line] Mega block between Bandra and Andheri from 11:00 AM to 04:00 PM.';
const harbour = '[Harbour Line] Signal failure between Vashi and Wadala Road from 11:30 AM to 02:30 PM.';

const reasons = (result: ReturnType<typeof analyzeCommuteLocal>) =>
  result.filteredAlerts.map((alert) => alert.ignoreReason);

test('a Central-only trip keeps the Central advisory and drops the Western one', () => {
  const kept = analyzeCommuteLocal({ ...base, origin: 'Bhandup', destination: 'CSMT', advisories_text: central });
  assert.equal(kept.matchedAlerts.length, 1);
  assert.equal(kept.filteredAlerts.length, 0);
  assert.equal(kept.matchedAlerts[0].corridor, 'Central');
  assert.equal(kept.verdict, 'REROUTE NEEDED');

  const dropped = analyzeCommuteLocal({ ...base, origin: 'Bhandup', destination: 'CSMT', advisories_text: western });
  assert.equal(dropped.matchedAlerts.length, 0);
  assert.equal(dropped.filteredAlerts.length, 1);
  assert.deepEqual(reasons(dropped), ['Different Corridor']);
  assert.equal(dropped.verdict, 'NO IMPACT');
});

test('a Western-only trip keeps the Western advisory and drops the Central one', () => {
  const kept = analyzeCommuteLocal({ ...base, origin: 'Andheri', destination: 'Churchgate', advisories_text: western });
  assert.equal(kept.matchedAlerts.length, 1);
  assert.equal(kept.matchedAlerts[0].corridor, 'Western');

  const dropped = analyzeCommuteLocal({ ...base, origin: 'Andheri', destination: 'Churchgate', advisories_text: central });
  assert.equal(dropped.matchedAlerts.length, 0);
  assert.deepEqual(reasons(dropped), ['Different Corridor']);
});

test('a Harbour-only trip keeps the Harbour advisory and drops the Central one', () => {
  const kept = analyzeCommuteLocal({ ...base, origin: 'Vashi', destination: 'Wadala Road', advisories_text: harbour });
  assert.equal(kept.matchedAlerts.length, 1);
  assert.equal(kept.matchedAlerts[0].corridor, 'Harbour');

  const dropped = analyzeCommuteLocal({ ...base, origin: 'Vashi', destination: 'Wadala Road', advisories_text: central });
  assert.equal(dropped.matchedAlerts.length, 0);
  assert.deepEqual(reasons(dropped), ['Different Corridor']);
});

test('a cross-line trip through Dadar only keeps the corridor it actually shares', () => {
  // Dadar sits on both the Central and the Western line, CSMT on the Central one,
  // so the shared corridor is Central and a Western block is not this trip's problem.
  const result = analyzeCommuteLocal({ ...base, origin: 'Dadar', destination: 'CSMT', advisories_text: western });
  assert.equal(result.matchedAlerts.length, 0);
  assert.deepEqual(reasons(result), ['Different Corridor']);

  // The same trip does keep a Central block that sits on its own stretch of track.
  const centralFromDadar = analyzeCommuteLocal({
    ...base,
    origin: 'Dadar',
    destination: 'CSMT',
    advisories_text: '[Central Line] Mega block between Byculla and Matunga from 11:05 AM to 03:55 PM.',
  });
  assert.equal(centralFromDadar.matchedAlerts.length, 1);
  assert.equal(centralFromDadar.matchedAlerts[0].corridor, 'Central');
});

test('a Trans-Harbour trip through Thane keeps its own line advisory', () => {
  const result = analyzeCommuteLocal({
    ...base,
    origin: 'Thane',
    destination: 'Vashi',
    advisories_text: '[Trans-Harbour] Delay between Thane and Vashi from 11:30 AM to 02:00 PM.',
  });
  assert.equal(result.matchedAlerts.length, 1);
  assert.equal(result.filteredAlerts.length, 0);
});

test('a BEST feeder advisory is not dropped for a rail trip', () => {
  const result = analyzeCommuteLocal({
    ...base,
    origin: 'Bhandup',
    destination: 'CSMT',
    advisories_text: '[BEST] Route 498 diverted near Bhandup Station (W) from 11:00 AM to 03:00 PM.',
  });
  assert.equal(result.matchedAlerts.length, 1);
  assert.equal(result.matchedAlerts[0].corridor, 'BEST');
});

test('Train mode drops a BEST advisory and BEST mode drops a rail one', () => {
  const trainOnly = analyzeCommuteLocal({
    ...base,
    origin: 'Bhandup',
    destination: 'CSMT',
    mode: 'Train',
    advisories_text: '[BEST] Route 498 diverted near Bhandup Station (W) from 11:00 AM to 03:00 PM.',
  });
  assert.equal(trainOnly.matchedAlerts.length, 0);
  assert.deepEqual(reasons(trainOnly), ['Different Corridor']);

  const bestOnly = analyzeCommuteLocal({
    ...base,
    origin: 'Bhandup',
    destination: 'CSMT',
    mode: 'BEST',
    advisories_text: central,
  });
  assert.equal(bestOnly.matchedAlerts.length, 0);
  assert.deepEqual(reasons(bestOnly), ['Different Corridor']);
});

test('a mixed advisory block keeps exactly the relevant lines', () => {
  const result = analyzeCommuteLocal({
    ...base,
    origin: 'Bhandup',
    destination: 'CSMT',
    advisories_text: [central, western, harbour].join('\n\n'),
  });
  assert.equal(result.matchedAlerts.length, 1);
  assert.equal(result.matchedAlerts[0].corridor, 'Central');
  assert.equal(result.filteredAlerts.length, 2);
  assert.deepEqual(reasons(result).sort(), ['Different Corridor', 'Different Corridor']);
  assert.equal(result.matchedCount, 1);
  assert.equal(result.filteredCount, 2);
});
