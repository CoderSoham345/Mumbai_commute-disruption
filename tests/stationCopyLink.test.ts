import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';

async function withMockDom(
  url: string,
  options: {
    writeText?: (text: string) => Promise<void>;
    execCommand?: (cmd: string) => boolean;
  },
  run: (dom: JSDOM) => Promise<void>,
) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url });
  const globals = globalThis as unknown as Record<string, unknown>;
  const previous = new Map<string, PropertyDescriptor | undefined>();

  Object.defineProperty(dom.window.navigator, 'clipboard', {
    configurable: true,
    value: options.writeText ? { writeText: options.writeText } : undefined,
  });

  if (options.execCommand) {
    Object.defineProperty(dom.window.document, 'execCommand', {
      configurable: true,
      value: options.execCommand,
    });
  }

  for (const [key, value] of Object.entries({
    window: dom.window,
    document: dom.window.document,
    navigator: dom.window.navigator,
    HTMLElement: dom.window.HTMLElement,
    SVGElement: dom.window.SVGElement,
    IS_REACT_ACT_ENVIRONMENT: true,
  })) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }

  try {
    await run(dom);
  } finally {
    dom.window.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globals[key];
    }
  }
}

test('buildStationShareUrl encodes canonical station IDs with tab=map', async () => {
  await withMockDom('https://commute.example/', {}, async () => {
    const querySync = await import('../src/hooks/useRouteQuerySync');
    assert.equal(typeof querySync.buildStationShareUrl, 'function');
    assert.equal(
      querySync.buildStationShareUrl('Dadar'),
      'https://commute.example/?tab=map&station=dadar',
    );
    assert.equal(
      querySync.buildStationShareUrl('Mumbai Central'),
      'https://commute.example/?tab=map&station=mumbai+central',
    );
  });
});

test('resolveStationFromQuery parses ?station and falls back to Kurla', async () => {
  await withMockDom('https://commute.example/?tab=map&station=dadar', {}, async (dom) => {
    const mapModule = await import('../src/components/TransitMapView');
    assert.equal(typeof mapModule.resolveStationFromQuery, 'function');
    assert.equal(mapModule.resolveStationFromQuery('?tab=map&station=dadar'), 'Dadar');
    assert.equal(mapModule.resolveStationFromQuery('?station=nope'), 'Kurla');
    assert.equal(mapModule.resolveStationFromQuery(''), 'Kurla');

    const { createRoot } = await import('react-dom/client');
    const root = createRoot(dom.window.document.getElementById('root')!);
    try {
      await act(async () => {
        root.render(React.createElement(mapModule.TransitMapView, {
          origin: 'Bhandup',
          destination: 'CSMT',
          setOrigin: () => {},
          setDestination: () => {},
          mapAlerts: [],
          timeShifts: [],
        }));
      });
      const doc = dom.window.document;
      assert.equal(doc.querySelector('#station-inspector h3')?.textContent, 'Dadar');
      assert.equal(
        doc.activeElement,
        doc.querySelector('[aria-label="Inspect Dadar station"]'),
      );
    } finally {
      await act(async () => root.unmount());
    }
  });
});

test('Copy Link copies the station deep link and announces success', async () => {
  const copied: string[] = [];
  await withMockDom(
    'https://commute.example/?tab=map&station=dadar',
    {
      writeText: async (text) => {
        copied.push(text);
      },
    },
    async (dom) => {
      const { TransitMapView } = await import('../src/components/TransitMapView');
      const { createRoot } = await import('react-dom/client');
      const root = createRoot(dom.window.document.getElementById('root')!);
      try {
        await act(async () => {
          root.render(React.createElement(TransitMapView, {
            origin: 'Bhandup',
            destination: 'CSMT',
            setOrigin: () => {},
            setDestination: () => {},
            mapAlerts: [],
            timeShifts: [],
          }));
        });
        const doc = dom.window.document;
        const copyBtn = doc.querySelector<HTMLButtonElement>('[aria-label="Copy link to Dadar station"]');
        assert.ok(copyBtn, 'Copy Link button should exist in the station inspector');
        await act(async () => {
          copyBtn.click();
        });
        assert.deepEqual(copied, ['https://commute.example/?tab=map&station=dadar']);
        assert.ok(doc.querySelector('#station-inspector')?.textContent?.includes('Link copied!'));
      } finally {
        await act(async () => root.unmount());
      }
    },
  );
});

test('Copy Link shows error message when clipboard copy fails', async () => {
  await withMockDom(
    'https://commute.example/?tab=map&station=dadar',
    {
      writeText: async () => {
        throw new Error('denied');
      },
      execCommand: () => false,
    },
    async (dom) => {
      const { TransitMapView } = await import('../src/components/TransitMapView');
      const { createRoot } = await import('react-dom/client');
      const root = createRoot(dom.window.document.getElementById('root')!);
      try {
        await act(async () => {
          root.render(React.createElement(TransitMapView, {
            origin: 'Bhandup',
            destination: 'CSMT',
            setOrigin: () => {},
            setDestination: () => {},
            mapAlerts: [],
            timeShifts: [],
          }));
        });
        const doc = dom.window.document;
        const copyBtn = doc.querySelector<HTMLButtonElement>('[aria-label="Copy link to Dadar station"]');
        assert.ok(copyBtn, 'Copy Link button should exist in the station inspector');
        await act(async () => {
          copyBtn.click();
        });
        const inspectorText = doc.querySelector('#station-inspector')?.textContent ?? '';
        assert.ok(inspectorText.includes('Could not copy link. Please copy it manually.'));
        assert.ok(!inspectorText.includes('Link copied!'));
      } finally {
        await act(async () => root.unmount());
      }
    },
  );
});
