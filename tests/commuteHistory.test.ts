import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import {
  clearCommuteHistory,
  COMMUTE_HISTORY_STORAGE_KEY,
  isPeakDeparture,
  loadCommuteHistory,
  recordLockedTrip,
  summarizeWeeklyCommute,
  type LockedTripEntry,
} from '../src/utils/commuteHistory';
import { WeeklyCommuteSnapshot } from '../src/components/WeeklyCommuteSnapshot';
import { I18nProvider } from '../src/i18n/I18nContext';

function createMemoryStorage(initial = new Map<string, string>()) {
  return {
    getItem: (key: string) => initial.get(key) ?? null,
    setItem: (key: string, value: string) => {
      initial.set(key, value);
    },
    removeItem: (key: string) => {
      initial.delete(key);
    },
  };
}

test('isPeakDeparture identifies Mumbai morning and evening peak windows', () => {
  assert.equal(isPeakDeparture('08:45 AM'), true);
  assert.equal(isPeakDeparture('18:15'), true);
  assert.equal(isPeakDeparture('12:30 PM'), false);
  assert.equal(isPeakDeparture('22:00'), false);
  assert.equal(isPeakDeparture('invalid'), false);
});

test('records, loads, validates, and clears commute history offline', () => {
  const store = createMemoryStorage();
  const baseNow = new Date(2026, 11, 31, 9, 0, 0).getTime();

  let history = loadCommuteHistory(store);
  assert.deepEqual(history, []);

  history = recordLockedTrip(
    history,
    {
      origin: 'Bhandup',
      destination: 'CSMT',
      departureTime: '08:45 AM',
      shiftedMinutes: 10,
      estimatedMinutesSaved: 15,
      timestampMs: baseNow,
    },
    store,
  );
  assert.equal(history.length, 1);
  assert.equal(loadCommuteHistory(store).length, 1);

  store.setItem(
    COMMUTE_HISTORY_STORAGE_KEY,
    JSON.stringify([history[0], { invalid: true }, { id: '', timestampMs: -1 }]),
  );
  assert.equal(loadCommuteHistory(store).length, 1);

  const cleared = clearCommuteHistory(store);
  assert.deepEqual(cleared, []);
  assert.deepEqual(loadCommuteHistory(store), []);
});

test('handles blocked localStorage gracefully without throwing', () => {
  const blocked = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
    removeItem: () => {
      throw new Error('blocked');
    },
  };
  assert.deepEqual(loadCommuteHistory(blocked), []);
  const next = recordLockedTrip(
    [],
    { origin: 'Dadar', destination: 'Andheri', departureTime: '09:00', timestampMs: 1700000000000 },
    blocked,
  );
  assert.equal(next.length, 1);
  assert.deepEqual(clearCommuteHistory(blocked), []);
});

test('summarizeWeeklyCommute aggregates corridor frequency, peak split, savings, and streak', () => {
  const dayMs = 24 * 60 * 60 * 1000;
  const now = new Date(2026, 11, 31, 12, 0, 0).getTime();
  const entries: LockedTripEntry[] = [
    {
      id: 'old',
      origin: 'Thane',
      destination: 'CSMT',
      corridor: 'Thane → CSMT',
      departureTime: '09:00 AM',
      isPeakHour: true,
      shiftedMinutes: 15,
      estimatedMinutesSaved: 20,
      timestampMs: now - 9 * dayMs,
    },
    {
      id: 'd2',
      origin: 'Bhandup',
      destination: 'CSMT',
      corridor: 'Bhandup → CSMT',
      departureTime: '08:45 AM',
      isPeakHour: true,
      shiftedMinutes: 10,
      estimatedMinutesSaved: 15,
      timestampMs: now - 2 * dayMs,
    },
    {
      id: 'd1',
      origin: 'Bhandup',
      destination: 'CSMT',
      corridor: 'Bhandup → CSMT',
      departureTime: '01:00 PM',
      isPeakHour: false,
      shiftedMinutes: 0,
      estimatedMinutesSaved: 0,
      timestampMs: now - 1 * dayMs,
    },
    {
      id: 'd0',
      origin: 'Dadar',
      destination: 'Andheri',
      corridor: 'Dadar → Andheri',
      departureTime: '06:30 PM',
      isPeakHour: true,
      shiftedMinutes: 5,
      estimatedMinutesSaved: 10,
      timestampMs: now,
    },
  ];

  const summary = summarizeWeeklyCommute(entries, now);
  assert.equal(summary.totalTrips, 3);
  assert.equal(summary.topCorridor, 'Bhandup → CSMT');
  assert.equal(summary.topCorridorCount, 2);
  assert.equal(summary.peakTrips, 2);
  assert.equal(summary.offPeakTrips, 1);
  assert.equal(summary.minutesSaved, 25);
  assert.equal(summary.commuteStreakDays, 3);
});

test('WeeklyCommuteSnapshot renders metrics, collapses, and triggers one-click clear history', async () => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true });
  const { window } = dom;
  Object.assign(globalThis, {
    window,
    document: window.document,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  });

  const now = new Date(2026, 11, 31, 12, 0, 0).getTime();
  const sampleHistory: LockedTripEntry[] = [
    {
      id: 't1',
      origin: 'Bhandup',
      destination: 'CSMT',
      corridor: 'Bhandup → CSMT',
      departureTime: '08:45 AM',
      isPeakHour: true,
      shiftedMinutes: 10,
      estimatedMinutesSaved: 15,
      timestampMs: now,
    },
  ];

  let cleared = false;
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(window.document.getElementById('root')!);

  await act(async () => {
    root.render(
      React.createElement(
        I18nProvider,
        null,
        React.createElement(WeeklyCommuteSnapshot, {
          history: sampleHistory,
          nowMs: now,
          onClearHistory: () => {
            cleared = true;
          },
        }),
      ),
    );
  });

  const text = window.document.body.textContent ?? '';
  assert.match(text, /Weekly Commute Snapshot/);
  assert.match(text, /Bhandup → CSMT/);
  assert.match(text, /15m/);
  assert.match(text, /1d streak/);

  const clearBtn = Array.from(window.document.querySelectorAll('button')).find((b) =>
    b.textContent?.includes('Clear History'),
  );
  assert.ok(clearBtn);
  await act(async () => {
    clearBtn.click();
  });
  assert.equal(cleared, true);

  const toggleBtn = window.document.querySelector('button[aria-controls="weekly-commute-snapshot-body"]') as HTMLButtonElement;
  assert.equal(toggleBtn.getAttribute('aria-expanded'), 'true');
  await act(async () => {
    toggleBtn.click();
  });
  assert.equal(toggleBtn.getAttribute('aria-expanded'), 'false');
  assert.equal(window.document.getElementById('weekly-commute-snapshot-body'), null);

  await act(async () => root.unmount());
});
