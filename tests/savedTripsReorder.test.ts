import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import { I18nProvider } from '../src/i18n/I18nContext';
import { OverviewWorkbench } from '../src/components/OverviewWorkbench';

const KEY = 'aura_custom_commute_presets_v1';
const trips = ['A', 'B', 'C'].map((name) => ({
  id: `custom-${name}`,
  label: `Trip ${name}`,
  origin: `Origin ${name}`,
  destination: 'CSMT',
  travelTime: '09:00 AM',
  bufferMinutes: 30,
  modeFilter: 'All',
}));
const noop = () => {};

function renderTree() {
  return React.createElement(
    I18nProvider,
    null,
    React.createElement(OverviewWorkbench, {
      origin: 'Bhandup',
      setOrigin: noop,
      destination: 'CSMT',
      setDestination: noop,
      onSwapStations: noop,
      travelTime: '09:00 AM',
      setTravelTime: noop,
      bufferMinutes: 30,
      setBufferMinutes: noop,
      modeFilter: 'All',
      setModeFilter: noop,
      rawAdvisoriesText: '',
      setRawAdvisoriesText: noop,
      analysisResult: null,
      isLoading: false,
      onAnalyze: noop,
      onJumpView: noop,
      selectedTrip: null,
      onSelectTrip: noop,
      weatherMode: 'normal',
      setWeatherMode: noop,
    }),
  );
}

async function withWorkbench(fn: (window: JSDOM['window'], container: HTMLElement) => Promise<void>) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', {
    url: 'http://localhost/',
    pretendToBeVisual: true,
  });
  const { window } = dom;
  const globals = globalThis as unknown as Record<string, unknown>;
  const previous = new Map<string, PropertyDescriptor | undefined>();
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    navigator: window.navigator,
    Node: window.Node,
    HTMLElement: window.HTMLElement,
    SVGElement: window.SVGElement,
    IS_REACT_ACT_ENVIRONMENT: true,
  })) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  window.localStorage.setItem(KEY, JSON.stringify(trips));
  const { createRoot } = await import('react-dom/client');
  const container = window.document.getElementById('root')!;
  const root = createRoot(container);
  try {
    await act(async () => root.render(renderTree()));
    await fn(window, container);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globals[key];
    }
  }
}

const storedIds = (window: JSDOM['window']) =>
  JSON.parse(window.localStorage.getItem(KEY) || '[]').map((t: { id: string }) => t.id);

const applyLabels = (container: HTMLElement) =>
  [...container.querySelectorAll('button')]
    .map((b) => b.textContent?.trim())
    .filter((label): label is string => Boolean(label && /^Trip [ABC]$/.test(label)));

test('move controls reorder saved trips, persist order, restore focus and announce the move', async () => {
  await withWorkbench(async (window, container) => {
    const moveRight = container.querySelector<HTMLButtonElement>('button[aria-label="Move Trip A right"]')!;
    assert.ok(moveRight);
    await act(async () => moveRight.click());

    assert.deepEqual(storedIds(window), ['custom-B', 'custom-A', 'custom-C']);
    assert.deepEqual(applyLabels(container), ['Trip B', 'Trip A', 'Trip C']);
    assert.equal(document.activeElement?.getAttribute('aria-label'), 'Move Trip A right');
    assert.equal(container.querySelector('[role="status"]')?.textContent, 'Moved Trip A to position 2 of 3');

    // Moving back to the first slot disables the left button, so focus shifts to the right one.
    const moveLeft = container.querySelector<HTMLButtonElement>('button[aria-label="Move Trip A left"]')!;
    await act(async () => moveLeft.click());
    assert.deepEqual(storedIds(window), ['custom-A', 'custom-B', 'custom-C']);
    assert.equal(container.querySelector<HTMLButtonElement>('button[aria-label="Move Trip A left"]')?.disabled, true);
    assert.equal(document.activeElement?.getAttribute('aria-label'), 'Move Trip A right');
  });
});

test('dragging a saved trip onto another moves it into that slot and persists', async () => {
  await withWorkbench(async (window, container) => {
    const dragStart = new window.Event('dragstart', { bubbles: true, cancelable: true });
    Object.defineProperty(dragStart, 'dataTransfer', {
      value: { effectAllowed: '', dropEffect: '', setData: noop, getData: () => '' },
    });
    const source = container.querySelector<HTMLButtonElement>('button[aria-label="Move Trip C left"]')!.parentElement!;
    await act(async () => source.dispatchEvent(dragStart));

    const dragOver = new window.Event('dragover', { bubbles: true, cancelable: true });
    Object.defineProperty(dragOver, 'dataTransfer', {
      value: { effectAllowed: '', dropEffect: '', setData: noop, getData: () => '' },
    });
    const target = container.querySelector<HTMLButtonElement>('button[aria-label="Move Trip A left"]')!.parentElement!;
    await act(async () => target.dispatchEvent(dragOver));

    const drop = new window.Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(drop, 'dataTransfer', {
      value: { effectAllowed: '', dropEffect: '', setData: noop, getData: () => '' },
    });
    await act(async () => target.dispatchEvent(drop));

    assert.deepEqual(storedIds(window), ['custom-C', 'custom-A', 'custom-B']);
    assert.deepEqual(applyLabels(container), ['Trip C', 'Trip A', 'Trip B']);
    assert.equal(container.querySelector('[role="status"]')?.textContent, 'Moved Trip C to position 1 of 3');
  });
});
