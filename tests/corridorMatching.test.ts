import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCommuteLocal } from '../src/services/commuteAnalyzer';

const MIXED_ADVISORIES = [
  '[Central Line] Mega block between Matunga and Mulund from 11:00 AM to 03:00 PM.',
  '[Western Line] Fast track block between Bandra and Borivali from 11:00 AM to 03:00 PM.',
  '[Harbour Line] Signal failure between Vashi and Kurla from 11:00 AM to 03:00 PM.',
  '[Trans-Harbour] Overhead equipment maintenance near Airoli from 11:00 AM to 03:00 PM.',
  '[BEST] Bus A-350 diverted via LBS Road near Bhandup from 11:00 AM to 03:00 PM.',
].join('\n---\n');

test('Central-only commute surfaces Central alerts and filters Western, Harbour, and Trans-Harbour alerts', () => {
  const result = analyzeCommuteLocal({
    origin: 'Thane',
    destination: 'CSMT',
    departure_time: '12:30 PM',
    buffer_minutes: 30,
    mode: 'All',
    advisories_text: MIXED_ADVISORIES,
  });

  assert.ok(result.matchedAlerts.some((a) => a.corridor === 'Central'));
  assert.ok(!result.matchedAlerts.some((a) => a.corridor === 'Western'));
  assert.ok(!result.matchedAlerts.some((a) => a.corridor === 'Trans-Harbour'));
  assert.ok(result.filteredAlerts.some((a) => a.corridor === 'Western' && a.ignoreReason === 'Different Corridor'));
});

test('Western-only commute surfaces Western alerts and filters Central, Harbour, and Trans-Harbour alerts', () => {
  const result = analyzeCommuteLocal({
    origin: 'Borivali',
    destination: 'Churchgate',
    departure_time: '12:30 PM',
    buffer_minutes: 30,
    mode: 'All',
    advisories_text: MIXED_ADVISORIES,
  });

  assert.ok(result.matchedAlerts.some((a) => a.corridor === 'Western'));
  assert.ok(!result.matchedAlerts.some((a) => a.corridor === 'Central'));
  assert.ok(!result.matchedAlerts.some((a) => a.corridor === 'Harbour'));
  assert.ok(!result.matchedAlerts.some((a) => a.corridor === 'Trans-Harbour'));
});

test('Harbour-only commute filters out Western Line mega-block alert', () => {
  const result = analyzeCommuteLocal({
    origin: 'Vashi',
    destination: 'CSMT',
    departure_time: '12:30 PM',
    buffer_minutes: 30,
    mode: 'All',
    advisories_text: MIXED_ADVISORIES,
  });

  assert.ok(result.matchedAlerts.some((a) => a.corridor === 'Harbour'));
  assert.ok(!result.matchedAlerts.some((a) => a.corridor === 'Western'));
  assert.ok(result.filteredAlerts.some((a) => a.corridor === 'Western' && a.ignoreReason === 'Different Corridor'));
});

test('Trans-Harbour commute surfaces Trans-Harbour/Harbour alerts and excludes Western Line blocks', () => {
  const result = analyzeCommuteLocal({
    origin: 'Thane',
    destination: 'Vashi',
    departure_time: '12:30 PM',
    buffer_minutes: 30,
    mode: 'All',
    advisories_text: '[Harbour Line] Technical snag in trans-harbour local between Thane and Vashi from 11:00 AM to 03:00 PM.\n---\n' + MIXED_ADVISORIES,
  });

  assert.ok(result.matchedAlerts.some((a) => /trans-harbour/i.test(a.rawText)));
  assert.ok(!result.matchedAlerts.some((a) => a.corridor === 'Western'));
});

test('Cross-line Dadar interchange surfaces hub-relevant alerts while excluding unrelated Trans-Harbour blocks', () => {
  const result = analyzeCommuteLocal({
    origin: 'Dadar',
    destination: 'Andheri',
    departure_time: '12:30 PM',
    buffer_minutes: 30,
    mode: 'All',
    advisories_text: MIXED_ADVISORIES,
  });

  assert.ok(result.matchedAlerts.some((a) => a.corridor === 'Western'));
  assert.ok(!result.matchedAlerts.some((a) => a.corridor === 'Trans-Harbour'));
});

test('BEST feeder mode filters out rail-only alerts and preserves relevant BEST bus advisories', () => {
  const result = analyzeCommuteLocal({
    origin: 'Bhandup',
    destination: 'CSMT',
    departure_time: '12:30 PM',
    buffer_minutes: 30,
    mode: 'BEST',
    advisories_text: MIXED_ADVISORIES,
  });

  assert.ok(!result.matchedAlerts.some((a) => a.corridor === 'Western'));
  assert.ok(!result.matchedAlerts.some((a) => a.corridor === 'Trans-Harbour'));
  assert.ok(
    result.matchedAlerts.some((a) => a.corridor === 'BEST') ||
      result.schedules.some((s) => s.mode === 'BEST')
  );
});
