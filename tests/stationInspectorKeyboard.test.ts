import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import { TransitMapView } from '../src/components/TransitMapView';

test('station inspector supports keyboard activation and Escape without changing the route', async () => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost/' });
  const globals = globalThis as unknown as Record<string, unknown>;
  const previous = new Map<string, PropertyDescriptor | undefined>();
  for (const [key, value] of Object.entries({
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
    HTMLElement: dom.window.HTMLElement, SVGElement: dom.window.SVGElement,
    IS_REACT_ACT_ENVIRONMENT: true,
  })) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(dom.window.document.getElementById('root')!);
  let routeChanges = 0;
  try {
    await act(async () => root.render(React.createElement(TransitMapView, {
      origin: 'Bhandup', destination: 'CSMT',
      setOrigin: () => { routeChanges++; }, setDestination: () => { routeChanges++; },
      mapAlerts: [], timeShifts: [],
    })));
    const doc = dom.window.document;
    const marker = doc.querySelector<SVGGElement>('[aria-label="Inspect Dadar station"]')!;
    assert.ok(marker);
    await act(async () => {
      marker.dispatchEvent(new dom.window.MouseEvent('mouseover', { bubbles: true }));
    });
    assert.ok(doc.querySelector('[role="tooltip"]'));
    await act(async () => {
      doc.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    assert.equal(doc.querySelector('[role="tooltip"]'), null);
    assert.ok(doc.querySelector('#station-inspector'));
    marker.focus();
    await act(async () => {
      marker.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    assert.equal(doc.querySelector('#station-inspector h3')?.textContent, 'Dadar');
    const close = doc.querySelector<HTMLButtonElement>('[aria-label="Close station inspector"]')!;
    close.focus();
    await act(async () => {
      close.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    assert.equal(doc.querySelector('#station-inspector'), null);
    assert.equal(doc.activeElement, marker);
    assert.equal(routeChanges, 0);
    await act(async () => {
      marker.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    });
    assert.equal(doc.querySelector('#station-inspector h3')?.textContent, 'Dadar');
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globals[key];
    }
  }
});
