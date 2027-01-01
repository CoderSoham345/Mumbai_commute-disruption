import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/analyze';
import { setCachedSnapshot, type NormalizedDisruption } from '../src/services/cacheStore';
import { normalizeRawAdvisory, runIngestionPipeline } from '../src/services/feedIngestor';
import { uniqueIncidents } from '../src/utils/advisories';

const rail = normalizeRawAdvisory('[Central Line] Delay at Kurla.', 'rail');
const bus = normalizeRawAdvisory('[BEST Bus] DELAY   at Kurla', 'bus');

test('matching station reports collapse across modes without losing separate incidents', () => {
  assert.deepEqual(uniqueIncidents([rail, bus, rail]), [rail]);
  const distinct = [
    rail,
    { ...bus, timeWindow: '09:00 AM - 10:00 AM' },
    { ...bus, summary: 'Delay at Dadar' },
    { ...rail, summary: 'Service delayed' },
    { ...bus, summary: 'Service delayed' },
    { ...rail, incidentId: 'one' },
    { ...bus, incidentId: 'two' },
  ];
  assert.deepEqual(uniqueIncidents(distinct), distinct);
});

test('the API counts distinct relevant incidents and retains the strongest warning', async () => {
  const disruptions: NormalizedDisruption[] = [
    { ...rail, incidentId: 'shared', corridor: 'Western' },
    { ...rail, incidentId: 'shared' },
    { ...bus, incidentId: 'shared', severity: 'HIGH', summary: 'Bus diversion' },
    { ...rail, summary: 'Block at Mulund' },
  ];
  await setCachedSnapshot({ disruptions, lastSyncedAt: 'test', feedSourceStatus: 'LIVE' });
  const res = {
    setHeader() {},
    status(code: number) { assert.equal(code, 200); return this; },
    json(data: any) { return data; },
  };
  const result = await handler({ method: 'POST', body: {
    origin: 'Bhandup', destination: 'CSMT', corridor: 'Central', departureTime: '09:00 AM',
  } }, res);
  assert.deepEqual(result.matchedDisruptions, disruptions.slice(2));
  assert.equal(result.matchedCount, result.matchedDisruptions.length);
  assert.equal(result.filteredOutCount, 1);
  assert.match(result.bestDepartureWindow, /Shift/);
});

test('JSON feeds preserve distinct incident IDs even with identical summaries', async t => {
  const previous = process.env.TRANSIT_FEED_URLS;
  t.after(() => {
    if (previous === undefined) delete process.env.TRANSIT_FEED_URLS;
    else process.env.TRANSIT_FEED_URLS = previous;
  });
  process.env.TRANSIT_FEED_URLS = 'https://feed.invalid';
  t.mock.method(globalThis, 'fetch', async () => Response.json(
    [1, 1, 2].map(incidentId => ({ incidentId, summary: 'Delay at Kurla' }))
  ));
  const snapshot = await runIngestionPipeline();
  const live = snapshot.disruptions.filter(item => item.source === 'https://feed.invalid');
  assert.deepEqual(live.map(item => item.incidentId), ['1', '2']);
  assert.notEqual(live[0].id, live[1].id);
});
