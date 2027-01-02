import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import { filterByDirectness } from '../src/utils/directnessFilter';
import type { ScheduleRow } from '../src/types/commute';

const makeTrain = (id: string, overrides: Partial<ScheduleRow> = {}): ScheduleRow => ({
  id,
  mode: 'Train',
  lineOrRoute: 'Fast Local',
  trainType: 'Fast',
  scheduledDeparture: '09:15 AM',
  adjustedDeparture: '09:15 AM',
  durationMins: 35,
  adjustedDurationMins: 38,
  status: 'On Time',
  statusNote: 'Running on schedule',
  platformOrFrequency: 'Platform 2',
  ...overrides,
});

test('filterByDirectness keeps all candidates when directOnly is false', () => {
  const candidates: ScheduleRow[] = [
    makeTrain('direct-1', { routePath: { origin: 'Dadar', destination: 'Thane', corridors: ['Central'], hubs: [], provenance: 'confirmed' } }),
    makeTrain('transfer-1', { routePath: { origin: 'Dadar', destination: 'Thane', corridors: ['Western', 'Central'], hubs: ['Dadar'], provenance: 'confirmed' } }),
  ];

  const result = filterByDirectness(candidates, {
    origin: 'Dadar',
    destination: 'Thane',
    directOnly: false,
  });

  assert.equal(result.visibleCandidates.length, 2);
  assert.equal(result.nearestOneTransfer, null);
});

test('filterByDirectness hides transfer routes and keeps 0-transfer routes when directOnly is true', () => {
  const direct = makeTrain('direct-1', {
    routePath: { origin: 'Dadar', destination: 'Thane', corridors: ['Central'], hubs: [], provenance: 'confirmed' },
  });
  const transfer = makeTrain('transfer-1', {
    routePath: { origin: 'Dadar', destination: 'Thane', corridors: ['Western', 'Central'], hubs: ['Dadar'], provenance: 'confirmed' },
  });
  const bestBus: ScheduleRow = {
    id: 'best-1',
    mode: 'BEST',
    lineOrRoute: 'BEST A-422',
    scheduledDeparture: '09:20 AM',
    adjustedDeparture: '09:20 AM',
    durationMins: 40,
    adjustedDurationMins: 45,
    status: 'On Time',
    statusNote: 'Normal frequency',
    platformOrFrequency: 'Every 12m',
  };

  const result = filterByDirectness([transfer, direct, bestBus], {
    origin: 'Dadar',
    destination: 'Thane',
    directOnly: true,
  });

  assert.deepEqual(
    result.visibleCandidates.map((c) => c.id),
    ['direct-1', 'best-1'],
  );
  assert.equal(result.nearestOneTransfer, null);
});

test('filterByDirectness suggests nearest 1-transfer alternative when zero direct routes exist', () => {
  const candidates: ScheduleRow[] = [
    makeTrain('cross-1', { adjustedDeparture: '09:15 AM' }),
    makeTrain('cross-2', { adjustedDeparture: '09:25 AM' }),
  ];

  const result = filterByDirectness(candidates, {
    origin: 'Andheri',
    destination: 'Ghatkopar',
    directOnly: true,
  });

  assert.equal(result.visibleCandidates.length, 0);
  assert.ok(result.nearestOneTransfer);
  assert.equal(result.nearestOneTransfer.schedule.id, 'cross-1');
  assert.equal(result.nearestOneTransfer.hubName, 'Dadar');
});

test('TripPlannerPanel Step 2 Direct Only checkbox updates count, shows 1-transfer suggestion, and preserves weather and time', async () => {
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
  const { TripPlannerPanel } = await import('../src/components/TripPlannerPanel');

  const root = createRoot(window.document.getElementById('root')!);
  const travelTimeChanges: string[] = [];
  const noop = () => {};

  await act(async () => {
    root.render(
      React.createElement(
        I18nProvider,
        null,
        React.createElement(TripPlannerPanel, {
          origin: 'Andheri',
          setOrigin: noop,
          destination: 'Ghatkopar',
          setDestination: noop,
          onSwapStations: noop,
          travelTime: '09:15 AM',
          setTravelTime: (t: string) => travelTimeChanges.push(t),
          bufferMinutes: 30,
          setBufferMinutes: noop,
          modeFilter: 'All',
          setModeFilter: noop,
          schedules: [],
          selectedTrip: null,
          onSelectTrip: noop,
          onLockPlan: noop,
          weatherMode: 'heavy_rain',
        }),
      ),
    );
  });

  // Advance to Step 2
  const form = window.document.querySelector<HTMLFormElement>('#trip-planner-form')!;
  const submitButton = window.document.querySelector<HTMLButtonElement>('button[form="trip-planner-form"]')!;
  await act(async () => {
    form.requestSubmit(submitButton);
  });

  const countBadge = window.document.querySelector('[data-testid="step2-route-count"]');
  assert.ok(countBadge);
  assert.equal(countBadge.textContent?.trim(), '3 routes');

  const checkbox = window.document.querySelector<HTMLInputElement>('input[type="checkbox"]');
  assert.ok(checkbox, 'Direct Only checkbox should render in Step 2');
  assert.equal(checkbox.checked, false);

  await act(async () => {
    checkbox.click();
  });

  assert.equal(countBadge.textContent?.trim(), '0 routes');
  const emptyState = window.document.querySelector('[data-testid="direct-only-empty-state"]');
  assert.ok(emptyState, 'Calm empty state should appear when zero direct routes exist');
  assert.match(emptyState.textContent ?? '', /Dadar/);
  assert.deepEqual(travelTimeChanges, []);

  // Clicking "Show 1-transfer routes" restores routes
  const showTransfersBtn = Array.from(emptyState.querySelectorAll('button')).find((b) =>
    /Show 1-transfer routes/.test(b.textContent ?? ''),
  );
  assert.ok(showTransfersBtn);
  await act(async () => {
    showTransfersBtn.click();
  });

  assert.equal(countBadge.textContent?.trim(), '3 routes');
  assert.equal(window.document.querySelector('[data-testid="direct-only-empty-state"]'), null);

  await act(async () => {
    root.unmount();
  });
});
