import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import App from '../src/App';
import { TEXT_DEBOUNCE_MS } from '../src/hooks/useDebounce';
import { analyzeCommuteLocal } from '../src/services/commuteAnalyzer';

async function renderPlanner(t: TestContext) {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
  const { window } = dom;
  const { document } = window;
  window.HTMLElement.prototype.scrollIntoView = () => {};
  const requests: {
    origin: string;
    destination: string;
    time: string;
    signal: AbortSignal;
    finish: (delay: string) => void;
    fail: () => void;
  }[] = [];
  // Deliberately deliver late responses even when the caller aborts.
  const fetch = async (url: string, init: RequestInit) => {
    if (!url.endsWith('/api/analyze')) return Response.json({ status: 'healthy' });
    const input = JSON.parse(String(init.body));
    const result = analyzeCommuteLocal(input);
    return new Promise<Response>(resolve => requests.push({
      origin: input.origin, destination: input.destination, time: input.departure_time,
      signal: init.signal!,
      finish: delay => resolve(Response.json({
        ...result, estimatedDelay: delay, matched_alerts: result.matchedAlerts,
        filtered_noise: result.filteredAlerts, time_shift_options: result.timeShifts,
        reroute_options: result.reroutes, status_ping: result.statusPingMessage,
      })),
      fail: () => resolve(new Response('Unavailable', { status: 503 })),
    }));
  };
  const globals = globalThis as unknown as Record<string, unknown>;
  const previous = new Map<string, PropertyDescriptor | undefined>();
  for (const [key, value] of Object.entries({
    window, document, fetch, HTMLElement: window.HTMLElement, Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  })) {
    previous.set(key, Object.getOwnPropertyDescriptor(globals, key));
    Object.defineProperty(globals, key, { configurable: true, value });
  }
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(document.getElementById('root')!);
  t.after(async () => {
    await act(async () => root.unmount());
    window.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globals, key, descriptor);
      else delete globals[key];
    }
  });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const settle = () => act(async () => t.mock.timers.tick(TEXT_DEBOUNCE_MS));
  const click = (selector: string) => act(async () => document.querySelector<HTMLElement>(selector)!.click());
  const button = (prefix: string) => {
    const match = Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim().startsWith(prefix));
    assert.ok(match, prefix);
    return match;
  };
  const preset = (name: string) => act(async () => button(name + ':').click());
  await act(async () => root.render(React.createElement(App)));
  await click('button[title="API Settings"]');
  await click('input[type="checkbox"]');
  await act(async () => button('Close').click());
  return { document, requests, settle, click, preset, button };
}

test('rapid preset changes invalidate pending results even when returning to the same preset', async t => {
  const { document, requests, settle, preset, button } = await renderPlanner(t);
  await preset('Morning Rush Peak');
  await settle();
  const first = requests.at(-1)!;
  assert.equal(first.time, '08:45 AM');
  await preset('Sunday Mega-Block Test');
  assert.ok(first.signal.aborted, 'cancel before the next debounce expires');
  await act(async () => first.finish('obsolete'));
  assert.doesNotMatch(document.body.textContent, /obsolete/);
  await preset('Morning Rush Peak');
  await settle();
  const latest = requests.at(-1)!;
  assert.notEqual(latest, first);
  assert.equal(latest.time, '08:45 AM');
  assert.ok(button('Analyzing').disabled);
  await act(async () => latest.finish('latest delay'));
  assert.match(document.body.textContent, /latest delay/);
  assert.equal(button('Run Full Diff Analysis').disabled, false);
});

test('quick BEST preset analyzes the new stations once, after React commits the selection', async t => {
  const { requests, settle, button, document } = await renderPlanner(t);
  await act(async () => button('BEST Feeder Commute').click());
  const latest = requests.at(-1)!;
  assert.deepEqual([latest.origin, latest.destination], ['Bhandup Station (W)', 'Powai IIT Main Gate']);
  await settle();
  assert.equal(requests.length, 1);
  await act(async () => latest.finish('BEST delay'));
  assert.match(document.body.textContent, /BEST delay/);
});

test('station changes ignore late results and errors without clearing the latest loading state', async t => {
  const { document, requests, settle, click, preset, button } = await renderPlanner(t);
  await preset('Morning Rush Peak');
  await settle();
  const first = requests.at(-1)!;
  const select = async (id: string, station: string) => {
    await click('#trip-' + id);
    const option = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
      .find(item => item.textContent.includes(station));
    assert.ok(option, station);
    await act(async () => option.click());
    await settle();
  };
  await select('origin', 'Dadar');
  const second = requests.at(-1)!;
  await select('destination', 'Thane');
  const last = requests.at(-1)!;
  assert.deepEqual([last.origin, last.destination], ['Dadar', 'Thane']);
  await act(async () => second.fail());
  assert.ok(button('Analyzing').disabled);
  await act(async () => last.finish('current delay'));
  await act(async () => first.finish('old delay'));
  assert.match(document.body.textContent, /current delay/);
  assert.doesNotMatch(document.body.textContent, /old delay|showing local results/i);
});
