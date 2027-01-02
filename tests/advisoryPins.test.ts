import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import { AdvisoryList } from '../src/components/AdvisoryList';
import type { AdvisoryItem } from '../src/types/commute';

const storageKey = 'aura_pinned_advisories_v1';
const alerts: AdvisoryItem[] = ['Block', 'Delay', 'General'].map((summary, index) => ({
  id: 'report-' + index, summary, rawText: summary, corridor: 'Central',
  severity: index === 0 ? 'Block' : index === 1 ? 'Delay' : 'General',
  affectedSegment: { from: '', to: '' },
  timeWindow: { start: '', end: '', isSpecified: false },
}));

function setup(t: TestContext) {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.org' });
  const { document, localStorage } = dom.window;
  const globals = globalThis as unknown as Record<string, unknown>;
  const previous = new Map<string, PropertyDescriptor | undefined>();
  for (const [key, value] of Object.entries({ window: dom.window, document, IS_REACT_ACT_ENVIRONMENT: true })) {
    previous.set(key, Object.getOwnPropertyDescriptor(globals, key));
    Object.defineProperty(globals, key, { configurable: true, value });
  }
  const root = createRoot(document.getElementById('root')!);
  t.after(() => {
    act(() => root.unmount());
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globals, key, descriptor);
      else delete globals[key];
    }
    dom.window.close();
  });
  const render = (items = alerts, key = 'list') =>
    act(() => root.render(React.createElement(AdvisoryList, { alerts: items, key })));
  const order = () => Array.from(document.querySelectorAll('li p:last-child'), p => p.textContent);
  const button = (index: number) => document.querySelectorAll('button')[index];
  const toggle = (index: number) => act(() => button(index).click());
  return { render, order, button, toggle, localStorage, dom };
}

test('pins persist across remounts and unpinning restores the supplied order', t => {
  const { render, order, button, toggle, localStorage } = setup(t);
  render();
  assert.equal(button(2).getAttribute('aria-label'), 'Pin advisory — General');
  toggle(2);
  assert.deepEqual(order(), ['General', 'Block', 'Delay']);
  assert.equal(button(0).getAttribute('aria-pressed'), 'true');
  toggle(2);
  render(alerts, 'reload');
  assert.deepEqual(order(), ['Delay', 'General', 'Block']);
  assert.equal(button(0).getAttribute('aria-label'), 'Unpin advisory — Delay');
  toggle(0);
  toggle(0);
  assert.deepEqual(order(), ['Block', 'Delay', 'General']);
  assert.equal(localStorage.getItem(storageKey), '[]');
});

test('a local pin follows the report across line changes and ignores replacement reports', t => {
  const { render, button, toggle, order } = setup(t);
  const report = { ...alerts[1], id: 'adv-1' };
  render([report]);
  toggle(0);
  const replacement = { ...alerts[0], id: 'adv-1' };
  render([replacement]);
  assert.equal(button(0).getAttribute('aria-pressed'), 'false');
  render([replacement, { ...report, id: 'adv-2' }], 'reload');
  assert.deepEqual(order(), ['Delay', 'Block']);
});

test('invalid JSON, wrong shapes and mixed entries recover without affecting other keys', t => {
  const { render, order, toggle, localStorage } = setup(t);
  localStorage.setItem('other', 'keep');
  for (const value of ['{', 'null', '{}', '"report-1"']) {
    localStorage.setItem(storageKey, value);
    render(alerts, value);
    assert.deepEqual(order(), ['Block', 'Delay', 'General']);
    toggle(1);
    assert.equal(localStorage.getItem(storageKey), '["report-1"]');
  }
  localStorage.setItem(storageKey, '[null,42,{}," ","report-2","report-2"]');
  render();
  assert.deepEqual(order(), ['General', 'Block', 'Delay']);
  toggle(0);
  assert.equal(localStorage.getItem(storageKey), '[]');
  assert.equal(localStorage.getItem('other'), 'keep');
});

test('blocked storage still allows pinning and unpinning', t => {
  const { render, order, toggle, dom } = setup(t);
  Object.defineProperty(dom.window, 'localStorage', { get() { throw new Error('blocked'); } });
  render();
  toggle(1);
  assert.deepEqual(order(), ['Delay', 'Block', 'General']);
  toggle(0);
  assert.deepEqual(order(), ['Block', 'Delay', 'General']);
});
