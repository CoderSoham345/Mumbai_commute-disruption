import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import type { IncomingMessage, ServerResponse } from 'node:http';
import analyzeHandler from '../api/analyze';
import ingestHandler, { runIngestion } from '../api/ingest';
import { formatIST, type NormalizedAdvisory } from '../src/utils/advisories';
import { parseTimestamp } from '../src/utils/time';

const NOW = Date.parse('2026-12-28T12:00:00Z');
const NOW_IST = '28/12/2026, 17:30:00';
const OLD = Date.parse('2026-12-28T10:00:00Z');
const OLD_IST = '28/12/2026, 15:30:00';
const iso = (ms: number) => new Date(ms).toISOString();

/** Freezes the clock, stubs the feed, and returns a function that ingests one feed. */
function setup(t: TestContext) {
  const saved = ['AURA_ADVISORY_FEED_URL', 'INGEST_CRON_SECRET', 'TZ'].map(key => [key, process.env[key]] as const);
  t.after(() => {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  process.env.AURA_ADVISORY_FEED_URL = 'http://feed.invalid/advisories';
  delete process.env.INGEST_CRON_SECRET;
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  let feed: object[] = [];
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify(feed)));

  return async (items: object[], count = items.length) => {
    feed = items;
    const state = await runIngestion();
    // A failed ingest keeps the previous advisories, so check this run really produced them.
    assert.equal(state.lastIngestStatus, 'ok', state.lastError);
    assert.equal(state.advisories.length, count);
    return state.advisories;
  };
}

const istById = (advisories: NormalizedAdvisory[]) => Object.fromEntries(advisories.map(a => [a.id, a.updatedAtIST]));

function assertConsistent(advisories: NormalizedAdvisory[]) {
  for (const a of advisories) {
    assert.ok(Number.isFinite(a.updatedAtMs), `${a.id}: updatedAtMs is ${JSON.stringify(a.updatedAtMs)}`);
    assert.equal(a.updatedAtIST, formatIST(a.updatedAtMs), a.id);
  }
}

/** Each row is [id, upstream timestamp fields, expected IST]. */
async function assertRows(t: TestContext, rows: [string, object, string][]) {
  const advisories = await setup(t)(rows.map(([id, fields]) => ({ id, ...fields })));
  assert.deepEqual(istById(advisories), Object.fromEntries(rows.map(([id, , ist]) => [id, ist])));
  assertConsistent(advisories);
}

test('parseTimestamp accepts epoch numbers, ISO date-times and formatIST output', () => {
  const accepted: [unknown, number][] = [
    [OLD, OLD],
    [OLD / 1000, OLD],
    [1e11 - 1, (1e11 - 1) * 1000],
    [1e11, 1e11],
    ['2026-12-28T10:00:00Z', OLD],
    ['2026-12-28T10:00:00.000Z', OLD],
    ['2026-12-28T15:30:00+05:30', OLD],
    ['2026-12-28T05:00:00-05:00', OLD],
    ['2026-12-28T15:30:00', OLD],
    ['2026-12-28T15:30', OLD],
    [OLD_IST, OLD],
    ['2028-02-29T10:00:00Z', Date.parse('2028-02-29T10:00:00Z')],
    // Real days whose UTC day differs from the written one.
    ['2028-02-29T00:30:00+05:30', Date.parse('2028-02-28T19:00:00Z')],
    ['01/03/2026, 00:30:00', Date.parse('2026-02-28T19:00:00Z')],
  ];
  for (const [input, expected] of accepted) assert.equal(parseTimestamp(input), expected, String(input));
});

test('parseTimestamp returns null for everything else', () => {
  const rejected: unknown[] = [
    0, -1, NaN, Infinity, -Infinity, 1e18,
    '', 'not-a-date', '2026-12-28', '2026-12-28 10:00:00', '2026-12-28T10:00:00+0530', '1798452000000', '2026-13-40T10:00:00Z',
    null, undefined, true, {}, [],
    // Days that do not exist.
    '2026-02-30T10:00:00Z', '2026-04-31T10:00:00Z', '2026-02-29T10:00:00Z',
    '2026-02-30T10:00:00', '2026-02-30T10:00:00+05:30', '30/02/2026, 10:00:00',
  ];
  for (const input of rejected) assert.equal(parseTimestamp(input), null, String(input));
});

test('every upstream timestamp shape becomes matching IST and epoch ms', async t => {
  await assertRows(t, [
    ['updatedAt-utc', { updatedAt: iso(OLD) }, OLD_IST],
    ['updatedAtIST-utc-was-5.5h-off', { updatedAtIST: iso(OLD) }, OLD_IST],
    ['updatedAtMs-utc', { updatedAtMs: iso(OLD) }, OLD_IST],
    ['updatedAtMs-seconds', { updatedAtMs: OLD / 1000 }, OLD_IST],
    ['updatedAtMs-only', { updatedAtMs: OLD }, OLD_IST],
    ['updatedAt-offset', { updatedAt: '2026-12-28T10:00:00+05:30' }, '28/12/2026, 10:00:00'],
    ['updatedAtIST-offset', { updatedAtIST: '2026-12-28T10:00:00+05:30' }, '28/12/2026, 10:00:00'],
    ['updatedAtMs-offset', { updatedAtMs: '2026-12-28T10:00:00+05:30' }, '28/12/2026, 10:00:00'],
    ['already-formatted', { updatedAtIST: OLD_IST }, OLD_IST],
    ['both-consistent', { updatedAtMs: OLD, updatedAtIST: OLD_IST }, OLD_IST],
    ['ist-midnight', { updatedAt: '2026-12-27T18:30:00Z' }, '28/12/2026, 00:00:00'],
    ['before-new-year', { updatedAt: '2025-12-31T18:29:59Z' }, '31/12/2025, 23:59:59'],
    ['new-year', { updatedAt: '2025-12-31T18:30:00Z' }, '01/01/2026, 00:00:00'],
  ]);
});

test('the first valid of updatedAtMs, updatedAt, updatedAtIST wins, else ingest time', async t => {
  await assertRows(t, [
    ['all-three', { updatedAtMs: OLD, updatedAt: '2026-12-28T09:00:00Z', updatedAtIST: '28/12/2026, 13:30:00' }, OLD_IST],
    ['updatedAt-over-IST', { updatedAt: '2026-12-28T09:00:00Z', updatedAtIST: '28/12/2026, 13:30:00' }, '28/12/2026, 14:30:00'],
    ['bad-Ms', { updatedAtMs: 'garbage', updatedAt: iso(OLD) }, OLD_IST],
    ['zero-Ms', { updatedAtMs: 0, updatedAtIST: OLD_IST }, OLD_IST],
    ['bad-Ms-and-updatedAt', { updatedAtMs: null, updatedAt: '', updatedAtIST: iso(OLD) }, OLD_IST],
    ['none', {}, NOW_IST],
  ]);
});

test('future times are capped at ingest time', async t => {
  await assertRows(t, [
    ['future-Ms', { updatedAtMs: NOW + 600_000 }, NOW_IST],
    ['future-updatedAt', { updatedAt: iso(NOW + 600_000) }, NOW_IST],
    ['future-IST', { updatedAtIST: '29/12/2026, 09:00:00' }, NOW_IST],
  ]);
});

test('bad values fall back to ingest time without dropping any item', async t => {
  const bad = ['not-a-date', '', null, 0, -1, 1e18, {}];
  const rows = ['updatedAtMs', 'updatedAt', 'updatedAtIST'].flatMap(field =>
    bad.map((value): [string, object, string] => [`${field}=${JSON.stringify(value)}`, { [field]: value }, NOW_IST]),
  );
  await assertRows(t, [...rows, ['good', { updatedAt: iso(OLD) }, OLD_IST]]);
});

test('zone-less times mean IST whatever the host timezone', async t => {
  const ingest = setup(t);
  // [zone, UTC offset in minutes that proves Node picked up the change at runtime]
  for (const [zone, offset] of [['UTC', 0], ['Asia/Kolkata', -330], ['America/New_York', 300]] as const) {
    process.env.TZ = zone;
    assert.equal(new Date(NOW).getTimezoneOffset(), offset, zone);
    const advisories = await ingest([
      { id: 'updatedAt', updatedAt: '2026-12-28T10:00:00' },
      { id: 'updatedAtMs', updatedAtMs: '2026-12-28T10:00:00' },
      { id: 'updatedAtIST', updatedAtIST: '2026-12-28T10:00:00' },
      { id: 'formatted', updatedAtIST: '28/12/2026, 10:00:00' },
    ]);
    for (const a of advisories) {
      assert.equal(a.updatedAtMs, Date.parse('2026-12-28T04:30:00Z'), `${zone} ${a.id}`);
      assert.equal(a.updatedAtIST, '28/12/2026, 10:00:00', `${zone} ${a.id}`);
    }
  }
});

test('deduplication keeps the newer report in either feed order', async t => {
  const ingest = setup(t);
  const newer = NOW - 60_000;
  const older = NOW - 6 * 3_600_000;
  const pairs: [string, unknown, unknown][] = [
    ['ISO newer than ms', iso(newer), older],
    ['ms newer than ISO', newer, iso(older)],
    ['seconds newer than ms', newer / 1000, older],
    ['ms newer than seconds', newer, older / 1000],
    ['two ISO offsets', '2026-12-28T09:00:00Z', '2026-12-28T10:00:00+05:30'],
  ];
  for (const [name, newerValue, olderValue] of pairs) {
    const feed = [
      { id: name, summary: 'older', updatedAtMs: olderValue },
      { id: name, summary: 'newer', updatedAtMs: newerValue },
    ];
    for (const items of [feed, [...feed].reverse()]) {
      const advisories = await ingest(items, 1);
      assert.equal(advisories[0].summary, 'newer', `${name}, ${items[0].summary} first`);
      assertConsistent(advisories);
    }
  }
});

test('api/analyze returns the normalized timestamps that api/ingest stored', async t => {
  // Seeds the stubbed feed; the handler below ingests the same items again.
  await setup(t)([
    { id: 'a', updatedAtIST: iso(OLD) },
    { id: 'b', updatedAt: iso(OLD) },
    { id: 'impossible-day', updatedAt: '2026-02-30T10:00:00Z', updatedAtIST: OLD_IST },
  ]);
  const call = async (handler: (req: IncomingMessage, res: ServerResponse) => unknown) => {
    let body = '';
    const req = { headers: {}, socket: {} } as IncomingMessage;
    await handler(req, { setHeader() {}, end(text: string) { body = text; } } as unknown as ServerResponse);
    return JSON.parse(body);
  };

  const ingested = await call(ingestHandler);
  assert.equal(ingested.status, 'ok');
  assert.equal(ingested.count, 3);

  const { advisories, cacheStatus } = await call(analyzeHandler);
  assert.equal(cacheStatus, 'ok');
  assert.deepEqual(
    advisories.map((a: NormalizedAdvisory) => [a.id, a.updatedAtMs, a.updatedAtIST]),
    [['a', OLD, OLD_IST], ['b', OLD, OLD_IST], ['impossible-day', OLD, OLD_IST]],
  );
  assert.deepEqual(Object.keys(advisories[0]), ['id', 'corridor', 'station', 'severity', 'summary', 'source', 'updatedAtIST', 'updatedAtMs']);
});
