import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import {
  getIstMonth,
  isMumbaiMonsoonSeason,
  loadMonsoonNudgeDismissed,
  MONSOON_NUDGE_DISMISSED_KEY,
  saveMonsoonNudgeDismissed,
  shouldShowMonsoonNudge,
} from '../src/utils/monsoonNudge';
import { OverviewWorkbench } from '../src/components/OverviewWorkbench';
import { I18nProvider } from '../src/i18n/I18nContext';
import type { WeatherMode } from '../src/types/commute';

test('getIstMonth and isMumbaiMonsoonSeason respect Asia/Kolkata June-September boundaries', () => {
  // 2026-05-31 18:29:59 UTC == 2026-05-31 23:59:59 IST (May)
  assert.equal(getIstMonth(new Date('2026-05-31T18:29:59Z')), 5);
  assert.equal(isMumbaiMonsoonSeason(new Date('2026-05-31T18:29:59Z')), false);

  // 2026-05-31 18:30:00 UTC == 2026-06-01 00:00:00 IST (June)
  assert.equal(getIstMonth(new Date('2026-05-31T18:30:00Z')), 6);
  assert.equal(isMumbaiMonsoonSeason(new Date('2026-05-31T18:30:00Z')), true);

  // 2026-09-30 18:29:59 UTC == 2026-09-30 23:59:59 IST (September)
  assert.equal(getIstMonth(new Date('2026-09-30T18:29:59Z')), 9);
  assert.equal(isMumbaiMonsoonSeason(new Date('2026-09-30T18:29:59Z')), true);

  // 2026-09-30 18:30:00 UTC == 2026-10-01 00:00:00 IST (October)
  assert.equal(getIstMonth(new Date('2026-09-30T18:30:00Z')), 10);
  assert.equal(isMumbaiMonsoonSeason(new Date('2026-09-30T18:30:00Z')), false);
});

test('shouldShowMonsoonNudge only shows in Normal mode during monsoon when not dismissed', () => {
  const july = new Date('2026-07-15T10:00:00Z');
  const january = new Date('2026-01-15T10:00:00Z');

  assert.equal(shouldShowMonsoonNudge({ weatherMode: 'normal', dismissed: false, now: july }), true);
  assert.equal(shouldShowMonsoonNudge({ weatherMode: 'light_rain', dismissed: false, now: july }), false);
  assert.equal(shouldShowMonsoonNudge({ weatherMode: 'heavy_rain', dismissed: false, now: july }), false);
  assert.equal(shouldShowMonsoonNudge({ weatherMode: 'normal', dismissed: true, now: july }), false);
  assert.equal(shouldShowMonsoonNudge({ weatherMode: 'normal', dismissed: false, now: january }), false);
});

test('sessionStorage dismissal helpers safely persist and handle blocked storage', () => {
  const mem = new Map<string, string>();
  const storage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };
  assert.equal(loadMonsoonNudgeDismissed(storage), false);
  saveMonsoonNudgeDismissed(storage);
  assert.equal(mem.get(MONSOON_NUDGE_DISMISSED_KEY), '1');
  assert.equal(loadMonsoonNudgeDismissed(storage), true);

  const blocked = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  };
  assert.equal(loadMonsoonNudgeDismissed(blocked), false);
  saveMonsoonNudgeDismissed(blocked);
});

test('OverviewWorkbench renders monsoon nudge chip, allows switching without forcing, and dismisses cleanly', async () => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true });
  const { window } = dom;
  Object.assign(globalThis, {
    window,
    document: window.document,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  });

  const july = new Date('2026-07-15T10:00:00Z');
  let mode: WeatherMode = 'normal';
  let dismissed = false;
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(window.document.getElementById('root')!);

  const renderWorkbench = async () => {
    await act(async () => {
      root.render(
        React.createElement(
          I18nProvider,
          null,
          React.createElement(OverviewWorkbench, {
            origin: 'CSMT',
            setOrigin: () => {},
            destination: 'Thane',
            setDestination: () => {},
            onSwapStations: () => {},
            travelTime: '08:45 AM',
            setTravelTime: () => {},
            bufferMinutes: 30,
            setBufferMinutes: () => {},
            modeFilter: 'All',
            setModeFilter: () => {},
            rawAdvisoriesText: '',
            setRawAdvisoriesText: () => {},
            analysisResult: null,
            isLoading: false,
            onAnalyze: () => {},
            onJumpView: () => {},
            selectedTrip: null,
            onSelectTrip: () => {},
            weatherMode: mode,
            setWeatherMode: (next: WeatherMode) => {
              mode = next;
            },
            monsoonNudgeDismissed: dismissed,
            onDismissMonsoonNudge: () => {
              dismissed = true;
            },
            currentDate: july,
          }),
        ),
      );
    });
  };

  await renderWorkbench();
  assert.equal(mode, 'normal');

  const chip = window.document.querySelector('[data-testid="monsoon-nudge-chip"]');
  assert.ok(chip);
  const switchBtn = chip.querySelectorAll('button')[0];
  await act(async () => {
    switchBtn.click();
  });
  assert.equal(mode, 'heavy_rain');

  await renderWorkbench();
  assert.equal(window.document.querySelector('[data-testid="monsoon-nudge-chip"]'), null);

  mode = 'normal';
  await renderWorkbench();
  const dismissBtn = window.document.querySelector('[data-testid="monsoon-nudge-chip"]')?.querySelectorAll('button')[1];
  assert.ok(dismissBtn);
  await act(async () => {
    dismissBtn.click();
  });
  assert.equal(dismissed, true);

  await renderWorkbench();
  assert.equal(window.document.querySelector('[data-testid="monsoon-nudge-chip"]'), null);

  await act(async () => root.unmount());
});
