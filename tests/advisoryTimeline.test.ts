import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import {
  getAdvisoryAge,
  parseAdvisoryTimestamp,
  pruneStaleAdvisories,
  splitAdvisories,
  syncAdvisoryTimeline,
} from '../src/utils/advisoryTimeline';
import { analyzeCommuteLocal, SUNDAY_MEGA_BLOCK_PACK } from '../src/services/commuteAnalyzer';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const ist = (iso: string) => Date.parse(`${iso}+05:30`);
const NOW = ist('2026-12-31T14:00:00');

test('parseAdvisoryTimestamp reads labelled 12-hour and 24-hour clocks as IST', () => {
  const tenThirty = ist('2026-12-31T10:30:00');
  for (const label of ['Updated 10:30 AM', 'updated at: 10:30 am.', 'Issued at 10:30', 'As of 10:30 a.m.', 'Last updated - 10:30 AM']) {
    assert.equal(parseAdvisoryTimestamp(`[Central Line] Trains late. ${label}`, NOW), tenThirty, label);
  }
  assert.equal(parseAdvisoryTimestamp('Posted 12:05 AM', NOW), ist('2026-12-31T00:05:00'));
});

test('parseAdvisoryTimestamp puts a clock that is still ahead on the previous day', () => {
  assert.equal(parseAdvisoryTimestamp('Updated 11:45 PM', ist('2026-12-31T00:20:00')), ist('2026-12-30T23:45:00'));
  // A few minutes ahead is clock skew, not yesterday.
  assert.equal(parseAdvisoryTimestamp('Updated 2:05 PM', NOW), NOW);
});

test('parseAdvisoryTimestamp ignores block windows and invalid clocks', () => {
  for (const advisory of [...splitAdvisories(SUNDAY_MEGA_BLOCK_PACK), 'Updated 25:10', 'Updated 10:75 AM', 'Issued notice 4 for 10:30 AM', '']) {
    assert.equal(parseAdvisoryTimestamp(advisory, NOW), null, advisory);
  }
});

test('syncAdvisoryTimeline keeps the age of advisories that were already there', () => {
  const first = syncAdvisoryTimeline([], 'Morning alert', NOW);
  const second = syncAdvisoryTimeline(first, 'Fresh alert\n\nMorning alert\n---\nUpdated 1:00 PM: slow trains', NOW + HOUR);
  assert.deepEqual(second, [
    { text: 'Fresh alert', timestampMs: NOW + HOUR },
    { text: 'Morning alert', timestampMs: NOW },
    { text: 'Updated 1:00 PM: slow trains', timestampMs: NOW - HOUR },
  ]);
});

test('pruneStaleAdvisories drops only entries older than four hours', () => {
  const entries = [
    { text: 'stale', timestampMs: NOW - 4 * HOUR - 1 },
    { text: 'exactly 4h', timestampMs: NOW - 4 * HOUR },
    { text: 'fresh', timestampMs: NOW },
  ];
  assert.equal(pruneStaleAdvisories(entries, NOW), 'exactly 4h\n---\nfresh');
  assert.equal(pruneStaleAdvisories(entries.slice(0, 1), NOW), '');
});

test('getAdvisoryAge uses the largest whole unit and never goes negative', () => {
  assert.deepEqual(getAdvisoryAge(NOW + MINUTE, NOW), { unit: 'now' });
  assert.deepEqual(getAdvisoryAge(NOW - 59_999, NOW), { unit: 'now' });
  assert.deepEqual(getAdvisoryAge(NOW - 59 * MINUTE, NOW), { unit: 'minutes', count: 59 });
  assert.deepEqual(getAdvisoryAge(NOW - 2.9 * HOUR, NOW), { unit: 'hours', count: 2 });
});

test('empty advisory text means no advisories, while a missing field still loads the sample pack', () => {
  const trip = { origin: 'Bhandup', destination: 'CSMT', departure_time: '12:30 PM' };
  assert.equal(analyzeCommuteLocal(trip).verdict, 'REROUTE NEEDED');
  for (const advisories_text of ['', ' \n ']) {
    const result = analyzeCommuteLocal({ ...trip, advisories_text });
    assert.equal(result.verdict, 'NO IMPACT');
    assert.equal(result.estimatedDelay, '0 mins');
    assert.equal(result.matchedCount + result.filteredCount, 0);
  }
});

test('clearing stale advisories in the workbench recalculates the active route', async (t) => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost:3000/', pretendToBeVisual: true });
  const { window } = dom;
  const saved = { window: globalThis.window, document: globalThis.document, Node: globalThis.Node, fetch: globalThis.fetch };
  Object.assign(globalThis, {
    window, document: window.document, Node: window.Node, IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async () => new Response('{"status":"healthy"}', { status: 200 }),
  });
  window.HTMLElement.prototype.scrollIntoView = () => {};
  const { createRoot } = await import('react-dom/client');
  const { default: App } = await import('../src/App');
  const root = createRoot(window.document.getElementById('root')!);
  t.after(async () => {
    await act(async () => root.unmount());
    Object.assign(globalThis, saved, { IS_REACT_ACT_ENVIRONMENT: undefined });
    window.close();
  });

  const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 600)); });
  const textarea = () => window.document.querySelector('textarea')!;
  const clearButton = () => [...window.document.querySelectorAll('button')].find((b) => /Clear older than 4h/.test(b.textContent!))!;

  await act(async () => { root.render(React.createElement(App)); });
  await settle();
  assert.equal(clearButton().disabled, true);
  assert.match(window.document.body.textContent!, /REROUTE NEEDED/);

  const clock = new Date(Date.now() - 5 * HOUR).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
  const stale = `[Central Line] Signal failure near Kurla, trains delayed. Updated ${clock}.`;
  const fresh = '[Western Line] Trains delayed near Andheri.';
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')!.set!.call(textarea(), `${stale}\n---\n${fresh}`);
    textarea().dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  await settle();
  assert.match(window.document.body.textContent!, /REROUTE NEEDED/);
  assert.deepEqual([...window.document.querySelectorAll('time')].map((el) => el.textContent), ['Just now', '5h ago']);

  await act(async () => { clearButton().click(); });
  await settle();
  assert.equal(textarea().value, fresh);
  assert.match(window.document.body.textContent!, /NO IMPACT/);
  assert.doesNotMatch(window.document.body.textContent!, /REROUTE NEEDED/);
  assert.equal(clearButton().disabled, true);
});
