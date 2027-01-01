import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import React, { act, useState } from 'react';
import { buildRouteShareUrl, useRouteQuerySync } from '../src/hooks/useRouteQuerySync';
import { getInitialView, useTabQuerySync } from '../src/hooks/useTabQuerySync';
import { viewFromSearch } from '../src/utils/workspaceTabUrl';

const ROUTE = 'origin=Bhandup&dest=CSMT&time=12%3A30+PM&weather=normal';

/** Renders both URL hooks the way App does, on a page opened with the given query. */
async function withPage(
  search: string,
  callback: (page: {
    view: () => number;
    search: () => string;
    open: (view: number) => Promise<void>;
    setOrigin: (origin: string) => Promise<void>;
    go: (delta: number) => Promise<void>;
  }) => Promise<void>
) {
  const dom = new JSDOM('<div id="root"></div>', { url: `https://commute.example/${search}` });
  const globals: Record<string, unknown> = {
    window: dom.window,
    document: dom.window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const originals = Object.keys(globals).map(
    (key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const
  );
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }

  const { createRoot } = await import('react-dom/client');
  const root = createRoot(dom.window.document.getElementById('root')!);
  let state!: { view: number; setView: (v: number) => void; setOrigin: (o: string) => void };
  function Page() {
    const [view, setView] = useState(getInitialView);
    const [origin, setOrigin] = useState('Bhandup');
    useTabQuerySync(view, setView);
    useRouteQuerySync(origin, 'CSMT', '12:30 PM', 'normal');
    state = { view, setView, setOrigin };
    return null;
  }

  try {
    await act(async () => root.render(React.createElement(Page)));
    await callback({
      view: () => state.view,
      search: () => dom.window.location.search,
      open: (view) => act(async () => state.setView(view)),
      setOrigin: (origin) => act(async () => state.setOrigin(origin)),
      go: (delta) =>
        act(async () => {
          const moved = new Promise((resolve) =>
            dom.window.addEventListener('popstate', resolve, { once: true })
          );
          dom.window.history.go(delta);
          await moved;
        }),
    });
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

test('reads each tab name, and opens the workbench for missing or invalid values', () => {
  assert.deepEqual(
    ['workbench', 'map', 'schedules', 'diff', 'ping'].map((tab) => viewFromSearch(`?tab=${tab}`)),
    [1, 2, 3, 4, 5]
  );
  for (const search of ['', '?tab=', '?tab=unknown', '?tab=2', '?tab=MAP', '?origin=Thane']) {
    assert.equal(viewFromSearch(search), 1, search);
  }
});

test('opens the tab in the link and keeps it when the route is written to the URL', async () => {
  await withPage('?tab=schedules', async (page) => {
    assert.equal(page.view(), 3);
    assert.equal(page.search(), `?${ROUTE}&tab=schedules`);
  });
});

test('removes an invalid tab from the URL', async () => {
  await withPage('?tab=unknown', async (page) => {
    assert.equal(page.view(), 1);
    assert.equal(page.search(), `?${ROUTE}`);
  });
});

test('Back and Forward move between the opened tabs', async () => {
  await withPage('', async (page) => {
    await page.open(2);
    assert.equal(page.search(), `?${ROUTE}&tab=map`);
    await page.open(4);
    await page.go(-1);
    assert.equal(page.view(), 2);
    await page.go(-1);
    assert.equal(page.view(), 1);
    assert.equal(page.search(), `?${ROUTE}`);
    await page.go(2);
    assert.equal(page.view(), 4);
    assert.equal(page.search(), `?${ROUTE}&tab=diff`);
  });
});

test('Back keeps the current route in the URL', async () => {
  await withPage('', async (page) => {
    await page.open(2);
    await page.setOrigin('Thane');
    await page.go(-1);
    assert.equal(page.view(), 1);
    assert.equal(page.search(), `?${ROUTE.replace('Bhandup', 'Thane')}`);
  });
});

test('the share link includes the open tab', async () => {
  await withPage('?tab=map', async () => {
    assert.equal(
      buildRouteShareUrl('Bhandup', 'CSMT', '12:30 PM', 'normal'),
      `https://commute.example/?${ROUTE}&tab=map`
    );
  });
});
