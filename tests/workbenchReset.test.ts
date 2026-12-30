import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { OverviewWorkbench } from '../src/components/OverviewWorkbench';
import { UndoToast } from '../src/components/UndoToast';
import {
  createWorkbenchResetController,
  DEFAULT_PLANNER_STATE,
  UNDO_TOAST_MS,
  type PlannerState,
} from '../src/hooks/useWorkbenchReset';
import { SUNDAY_MEGA_BLOCK_PACK } from '../src/data/mumbaiTransitData';

const CUSTOM: PlannerState = {
  origin: 'Thane',
  destination: 'Churchgate',
  travelTime: '09:15 AM',
  bufferMinutes: 75,
  modeFilter: 'Train',
  rawAdvisoriesText: 'Custom advisory block: harbour line slow.',
  weatherMode: 'heavy_rain',
};

test('reset applies every planner default and undo restores the exact previous snapshot', () => {
  const applied: PlannerState[] = [];
  let state: PlannerState = { ...CUSTOM };
  const ctl = createWorkbenchResetController({
    getState: () => state,
    applyState: (next) => { state = next; applied.push(next); },
  });

  ctl.reset();
  assert.deepEqual(state, DEFAULT_PLANNER_STATE);
  assert.deepEqual(ctl.snapshot(), CUSTOM);
  assert.deepEqual(applied[applied.length - 1], DEFAULT_PLANNER_STATE);

  ctl.undo();
  assert.deepEqual(state, CUSTOM);
  assert.equal(ctl.snapshot(), null);
});

test('reset restores origin, destination, time, buffer, mode, weather and raw advisory text', () => {
  const ks: Array<keyof PlannerState> = [
    'origin', 'destination', 'travelTime', 'bufferMinutes', 'modeFilter', 'weatherMode', 'rawAdvisoriesText',
  ];
  for (const key of ks) {
    let state: PlannerState = { ...CUSTOM };
    const ctl = createWorkbenchResetController({
      getState: () => state,
      applyState: (next) => { state = next; },
    });
    ctl.reset();
    assert.equal(state[key], DEFAULT_PLANNER_STATE[key], `${key} should reset to the default`);
  }
});

test('reset from the default state still stores a snapshot so Undo is offered', () => {
  let state: PlannerState = { ...DEFAULT_PLANNER_STATE };
  const ctl = createWorkbenchResetController({
    getState: () => state,
    applyState: (next) => { state = next; },
  });
  ctl.reset();
  assert.notEqual(ctl.snapshot(), null);
  ctl.undo();
  assert.deepEqual(state, DEFAULT_PLANNER_STATE);
  assert.equal(ctl.snapshot(), null);
});

test('a second reset replaces the snapshot with the state at that moment', () => {
  let state: PlannerState = { ...CUSTOM };
  const ctl = createWorkbenchResetController({
    getState: () => state,
    applyState: (next) => { state = next; },
  });
  ctl.reset();
  assert.equal(state.origin, DEFAULT_PLANNER_STATE.origin);

  state = { ...state, origin: 'Kurla', rawAdvisoriesText: 'second custom block' };
  ctl.reset();
  ctl.undo();
  assert.equal(state.origin, 'Kurla');
  assert.equal(state.rawAdvisoriesText, 'second custom block');
});

test('dismiss clears the snapshot and undo without a snapshot is a no-op', () => {
  const applied: PlannerState[] = [];
  let state: PlannerState = { ...CUSTOM };
  const ctl = createWorkbenchResetController({
    getState: () => state,
    applyState: (next) => { state = next; applied.push(next); },
  });
  ctl.undo();
  assert.equal(applied.length, 0);
  ctl.reset();
  ctl.dismiss();
  assert.equal(ctl.snapshot(), null);
  const count = applied.length;
  ctl.undo();
  assert.equal(applied.length, count);
});

test('undo toast auto-dismisses after exactly 5 seconds', async () => {
  assert.equal(UNDO_TOAST_MS, 5000);
  const seen: Array<PlannerState | null> = [];
  let state: PlannerState = { ...CUSTOM };
  const ctl = createWorkbenchResetController({
    getState: () => state,
    applyState: (next) => { state = next; },
    onSnapshotChange: (s) => seen.push(s),
  });
  ctl.reset();
  assert.notEqual(ctl.snapshot(), null);
  await new Promise((r) => setTimeout(r, UNDO_TOAST_MS + 150));
  assert.equal(ctl.snapshot(), null);
  assert.equal(seen[seen.length - 1], null);
});

test('UndoToast renders a polite live region with message and Undo action only when visible', () => {
  const hidden = renderToStaticMarkup(React.createElement(UndoToast, { visible: false, onUndo: () => {}, onDismiss: () => {} }));
  assert.equal(hidden, '');

  let undoClicks = 0;
  let dismissClicks = 0;
  const html = renderToStaticMarkup(
    React.createElement(UndoToast, {
      visible: true,
      onUndo: () => { undoClicks += 1; },
      onDismiss: () => { dismissClicks += 1; },
    }),
  );
  assert.match(html, /role="status"/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /aria-atomic="true"/);
  assert.match(html, /data-testid="workbench-undo-toast"/);
  assert.match(html, /data-testid="workbench-undo"/);
  assert.match(html, />Undo</);
  assert.equal(undoClicks, 0);
  assert.equal(dismissClicks, 0);
});

test('OverviewWorkbench header exposes the Reset Workbench button', () => {
  const html = renderToStaticMarkup(
    React.createElement(OverviewWorkbench, {
      origin: CUSTOM.origin,
      setOrigin: () => {},
      destination: CUSTOM.destination,
      setDestination: () => {},
      onSwapStations: () => {},
      travelTime: CUSTOM.travelTime,
      setTravelTime: () => {},
      bufferMinutes: CUSTOM.bufferMinutes,
      setBufferMinutes: () => {},
      modeFilter: CUSTOM.modeFilter,
      setModeFilter: () => {},
      rawAdvisoriesText: CUSTOM.rawAdvisoriesText,
      setRawAdvisoriesText: () => {},
      analysisResult: null,
      isLoading: false,
      onAnalyze: () => {},
      onJumpView: () => {},
      selectedTrip: null,
      onSelectTrip: () => {},
      weatherMode: CUSTOM.weatherMode,
      setWeatherMode: () => {},
    }),
  );
  assert.match(html, /data-testid="reset-workbench"/);
  assert.match(html, /Reset Workbench/);
  // Toast is hidden until a reset happens.
  assert.ok(!html.includes('data-testid="workbench-undo-toast"'));
  // Sunday pack literal is not a value assertion here; the pack is the default advisory text.
  assert.equal(DEFAULT_PLANNER_STATE.rawAdvisoriesText, SUNDAY_MEGA_BLOCK_PACK);
});
