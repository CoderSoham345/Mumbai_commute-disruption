import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/analyze.js';
import { getCachedSnapshot, isFeedSnapshot, type FeedSnapshot } from '../src/services/cacheStore.js';
import { normalizeRawAdvisory } from '../src/services/feedIngestor.js';

const snapshot: FeedSnapshot = {
  disruptions: [normalizeRawAdvisory('Central train delay at Kurla', 'test')],
  lastSyncedAt: '2026-12-28T10:00:00Z',
  feedSourceStatus: 'LIVE',
};

test('snapshot guard checks nested fields and accepts empty snapshots', () => {
  assert.equal(isFeedSnapshot(snapshot), true);
  assert.equal(isFeedSnapshot({ ...snapshot, disruptions: [] }), true);
  for (const value of [
    null, [], {}, { ...snapshot, disruptions: null },
    { ...snapshot, disruptions: [null] },
    { ...snapshot, disruptions: [{ ...snapshot.disruptions[0], corridor: 'unknown' }] },
    { ...snapshot, disruptions: [{ ...snapshot.disruptions[0], summary: 42 }] },
    { ...snapshot, disruptions: [{ ...snapshot.disruptions[0], incidentId: null }] },
    { ...snapshot, feedSourceStatus: 'unknown' },
    { ...snapshot, lastSyncedAt: undefined },
  ]) assert.equal(isFeedSnapshot(value), false);
});

test('corrupt Redis snapshots warn once per read and the API recomputes safely', async t => {
  const keys = ['KV_REST_API_URL', 'KV_REST_API_TOKEN', 'TRANSIT_FEED_URLS'] as const;
  const previous = keys.map(key => process.env[key]);
  t.after(() => keys.forEach((key, i) => {
    if (previous[i] === undefined) delete process.env[key];
    else process.env[key] = previous[i];
  }));
  process.env.KV_REST_API_URL = 'https://redis.invalid';
  process.env.KV_REST_API_TOKEN = 'test-token';
  delete process.env.TRANSIT_FEED_URLS;
  let cached: unknown = JSON.stringify(snapshot);
  t.mock.method(globalThis, 'fetch', async (url: string | URL | Request) => {
    const path = String(url);
    if (path.includes('/get/')) return Response.json({ result: cached });
    if (path.includes('/incr/')) return Response.json({ result: 2 });
    return Response.json({ result: 'OK' });
  });
  const warn = t.mock.method(console, 'warn', () => {});
  assert.deepEqual(await getCachedSnapshot(), snapshot);
  assert.equal(warn.mock.callCount(), 0);
  for (const corrupt of ['{bad json', 'null', '{}', JSON.stringify({ ...snapshot, disruptions: [null] })]) {
    cached = corrupt;
    const before = warn.mock.callCount();
    let status = 0;
    const result = await handler({
      method: 'POST', headers: {}, body: {
        origin: 'Bhandup', destination: 'CSMT', corridor: 'Central', departureTime: '09:00 AM',
      },
    }, {
      setHeader() {},
      status(code: number) { status = code; return this; },
      json(body: unknown) { return body; },
    });
    assert.equal(status, 200);
    assert.ok(Array.isArray(result.matchedDisruptions));
    assert.ok(result.matchedDisruptions.length > 0);
    assert.equal(warn.mock.callCount(), before + 1);
    assert.match(String(warn.mock.calls.at(-1)?.arguments[0]), /Invalid cached advisory snapshot/);
  }
});
