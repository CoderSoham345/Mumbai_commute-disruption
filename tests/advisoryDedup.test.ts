import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MergedNoticesNote } from '../src/components/MergedNoticesNote';
import { analyzeCommuteClient, analyzeCommuteLocal } from '../src/services/commuteAnalyzer';

const trip = { origin: 'Bhandup', destination: 'CSMT', departure_time: '12:30 PM' };
const analyze = (...notices: string[]) => analyzeCommuteLocal({ ...trip, advisories_text: notices.join('\n---\n') });
const BLOCK = '[Central Line] Mega block between Matunga and Mulund from 11:00 AM to 03:00 PM.';

test('reworded copies of one notice count once', () => {
  const copies = [
    'FWD: Mega Block between Matunga and Mulund, 11:00 AM - 03:00 PM!!',
    '🚨 Attention commuters: megablock Matunga to Mulund 11:00 to 15:00 pls share 🙏',
    'Block between Matunga & Mulund from 11:00 AM to 3:00 PM',
  ];
  for (const copy of copies) {
    const result = analyze(BLOCK, copy);
    assert.equal(result.matchedCount, 1, copy);
    assert.equal(result.duplicatesMerged, 1, copy);
  }
  const all = analyze(BLOCK, ...copies);
  assert.equal(all.duplicatesMerged, 3);
  assert.equal(all.mapAlerts.length, 1);
  assert.equal(all.matchedAlerts[0].rawText, BLOCK);
  assert.match(all.explanation, /^1 advisory matches/);
});

test('notices that differ in any detail stay separate', () => {
  const different = [
    ['another time', 'Mega block between Matunga and Mulund from 11:00 AM to 04:00 PM.'],
    ['another stretch', 'Mega block between Dadar and Mulund from 11:00 AM to 03:00 PM.'],
    ['a track', 'Mega block between Matunga and Mulund on fast track from 11:00 AM to 03:00 PM.'],
    ['a direction', 'Mega block between Matunga and Mulund, up trains, from 11:00 AM to 03:00 PM.'],
    ['a day', 'Mega block between Matunga and Mulund tomorrow from 11:00 AM to 03:00 PM.'],
    ['a platform', 'Mega block between Matunga and Mulund, platform 4, from 11:00 AM to 03:00 PM.'],
    ['a cancelled block', 'Mega block cancelled between Matunga and Mulund from 11:00 AM to 03:00 PM.'],
    ['another cause', 'Signal failure between Matunga and Mulund from 11:00 AM to 03:00 PM.'],
  ];
  for (const [why, notice] of different) {
    const result = analyze(BLOCK, notice);
    assert.equal(result.matchedCount, 2, why);
    assert.equal(result.duplicatesMerged, 0, why);
  }
});

test('vague notices merge only when they use the same words', () => {
  assert.equal(analyze('Delay at Kurla', 'Please note: delays at Kurla!').matchedCount, 1);
  assert.equal(analyze('Signal failed at Kurla', 'Signals fail at Kurla').matchedCount, 1);
  assert.equal(analyze('Delay at Kurla due to signal failure', 'Delay at Kurla due to waterlogging').matchedCount, 2);
  assert.equal(analyze('Delay near Nehru Nagar', 'Delay near Tilak Nagar').matchedCount, 2);
  assert.equal(analyze('Delay of 15 mins at Kurla', 'Delay of 45 mins at Kurla').matchedCount, 2);
});

test('a duplicate that does not apply to the trip is not reported as merged', () => {
  const evening = '[Central Line] Block between Matunga and Mulund from 09:00 PM to 11:00 PM.';
  const result = analyze(BLOCK, evening, evening);
  assert.equal(result.filteredCount, 2);
  assert.equal(result.duplicatesMerged, 0);
});

test('backend results keep their merged count and add what the client merges', async t => {
  const alert = analyze(BLOCK).matchedAlerts[0];
  const respond = (extra: object) => t.mock.method(globalThis, 'fetch', async () => Response.json({
    matched_alerts: [alert, { ...alert, id: 'copy', rawText: `Fwd: ${BLOCK}` }],
    filtered_noise: [], time_shift_options: [], reroute_options: [], ...extra,
  }));
  const run = () => analyzeCommuteClient({
    origin: 'Bhandup', destination: 'CSMT', travelTime: '12:30 PM', bufferMinutes: 30, modeFilter: 'All',
    advisoriesText: BLOCK, tone: 'casual', useBackend: true, backendBaseUrl: 'http://test.invalid',
  });
  respond({});
  assert.equal((await run()).duplicatesMerged, 1);
  respond({ duplicatesMerged: 2 });
  const result = await run();
  assert.equal(result.duplicatesMerged, 3);
  assert.equal(result.matchedCount, 1);
});

test('the note appears only when something was merged', () => {
  const note = (count?: number) => renderToStaticMarkup(React.createElement(MergedNoticesNote, { count }));
  assert.equal(note(), '');
  assert.equal(note(0), '');
  assert.match(note(1), />1 duplicate notice merged</);
  assert.match(note(2), />2 duplicate notices merged</);
});
