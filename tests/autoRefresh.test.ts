import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import {
  createAutoRefreshController,
  formatCountdown,
  type AutoRefreshSnapshot,
} from '../src/hooks/useAutoRefresh';

test('formatCountdown formats seconds as MM:SS and clamps negatives', () => {
  assert.equal(formatCountdown(0), '00:00');
  assert.equal(formatCountdown(102), '01:42');
  assert.equal(formatCountdown(600), '10:00');
  assert.equal(formatCountdown(-5), '00:00');
});

test('createAutoRefreshController defaults to Off without scheduling timers', () => {
  let intervalCount = 0;
  let listenerCount = 0;
  let refreshCount = 0;
  const snapshots: AutoRefreshSnapshot[] = [];

  const target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> = {
    addEventListener: () => { listenerCount += 1; },
    removeEventListener: () => { listenerCount -= 1; },
  };

  const controller = createAutoRefreshController({
    intervalMinutes: 0,
    onRefresh: () => { refreshCount += 1; },
    onStateChange: (s) => snapshots.push(s),
    visibilityTarget: target,
    setIntervalFn: () => {
      intervalCount += 1;
      return 1 as unknown as ReturnType<typeof setInterval>;
    },
    clearIntervalFn: () => {},
  });

  controller.start();
  assert.equal(intervalCount, 0);
  assert.equal(listenerCount, 0);
  assert.equal(refreshCount, 0);
  assert.deepEqual(snapshots, [{ remainingSeconds: 0, isPaused: false }]);
  controller.dispose();
});

test('createAutoRefreshController ticks, triggers refresh, pauses when hidden, and cleans up on dispose', () => {
  let tickCallback: (() => void) | null = null;
  let clearedCount = 0;
  let visibilityHandler: (() => void) | null = null;
  let removedHandler = false;
  let visibilityState: DocumentVisibilityState = 'visible';
  let refreshCount = 0;
  let latest: AutoRefreshSnapshot = { remainingSeconds: 0, isPaused: false };

  const target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> = {
    addEventListener: (type, listener) => {
      if (type === 'visibilitychange' && typeof listener === 'function') {
        visibilityHandler = listener as () => void;
      }
    },
    removeEventListener: (type, listener) => {
      if (type === 'visibilitychange' && listener === visibilityHandler) {
        removedHandler = true;
      }
    },
  };

  const controller = createAutoRefreshController({
    intervalMinutes: 2,
    onRefresh: () => { refreshCount += 1; },
    onStateChange: (s) => { latest = s; },
    getVisibilityState: () => visibilityState,
    visibilityTarget: target,
    setIntervalFn: (fn) => {
      tickCallback = fn;
      return 42 as unknown as ReturnType<typeof setInterval>;
    },
    clearIntervalFn: () => {
      clearedCount += 1;
      tickCallback = null;
    },
  });

  const fireTick = () => {
    assert.ok(tickCallback, 'Expected active timer callback');
    tickCallback();
  };

  controller.start();
  assert.deepEqual(latest, { remainingSeconds: 120, isPaused: false });
  assert.ok(tickCallback);

  // Tick once -> 01:59
  fireTick();
  assert.deepEqual(latest, { remainingSeconds: 119, isPaused: false });

  // Hide tab -> pauses and clears timer
  visibilityState = 'hidden';
  visibilityHandler!();
  assert.deepEqual(latest, { remainingSeconds: 119, isPaused: true });
  assert.equal(clearedCount, 1);
  assert.equal(tickCallback, null);

  // Show tab -> resumes from 119
  visibilityState = 'visible';
  visibilityHandler!();
  assert.deepEqual(latest, { remainingSeconds: 119, isPaused: false });
  assert.ok(tickCallback);

  // Advance remaining 119 seconds -> triggers refresh and resets to 120
  for (let i = 0; i < 119; i += 1) {
    fireTick();
  }
  assert.equal(refreshCount, 1);
  assert.deepEqual(latest, { remainingSeconds: 120, isPaused: false });

  // Dispose -> clears timer and removes visibility listener
  controller.dispose();
  assert.equal(clearedCount, 2);
  assert.equal(removedHandler, true);
});

test('OverviewWorkbench renders Auto-Refresh selector defaulting to Off and shows countdown when enabled', async () => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true });
  const { window } = dom;
  Object.assign(globalThis, {
    window,
    document: window.document,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  });

  const { createRoot } = await import('react-dom/client');
  const { I18nProvider } = await import('../src/i18n/I18nContext');
  const { OverviewWorkbench } = await import('../src/components/OverviewWorkbench');

  const root = createRoot(window.document.getElementById('root')!);
  const noop = () => {};

  await act(async () => {
    root.render(
      React.createElement(
        I18nProvider,
        null,
        React.createElement(OverviewWorkbench, {
          origin: 'Dadar',
          setOrigin: noop,
          destination: 'Andheri',
          setDestination: noop,
          onSwapStations: noop,
          travelTime: '08:45 AM',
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
          onAutoRefresh: noop,
          onJumpView: noop,
          selectedTrip: null,
          onSelectTrip: noop,
          weatherMode: 'normal',
          setWeatherMode: noop,
        })
      )
    );
  });

  const select = window.document.querySelector<HTMLSelectElement>(
    'select[aria-label="Auto-refresh advisories interval"]'
  );
  assert.ok(select, 'Auto-Refresh select should render in the Intelligent Advisory Hub header');
  assert.equal(select.value, '0');
  assert.equal(window.document.querySelector('[data-testid="auto-refresh-countdown"]'), null);

  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value')?.set;
    setter?.call(select, '2');
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
  });

  const countdown = window.document.querySelector('[data-testid="auto-refresh-countdown"]');
  assert.ok(countdown, 'Countdown indicator should appear when an interval is selected');
  assert.match(countdown.textContent ?? '', /Next check in 02:00/);

  await act(async () => {
    root.unmount();
  });
});
