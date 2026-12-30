import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act, useState } from 'react';
import { JSDOM } from 'jsdom';
import { TripPlannerPanel } from '../src/components/TripPlannerPanel';
import { analyzeCommuteLocal } from '../src/services/commuteAnalyzer';
import type { CommuteModeFilter, ScheduleRow } from '../src/types/commute';
import type { CrowdLevel } from '../src/utils/crowdComfort';
import { findNearestLowerCrowd, suggestDepartureShift } from '../src/utils/shiftSuggestion';

test('suggests the nearest earlier departure at the start of a peak', () => {
  assert.deepEqual(suggestDepartureShift('08:15 AM', 'Bhandup', 'CSMT'), {
    offsetMinutes: -20, from: 'High', to: 'Low', departureTime: '07:55 AM',
  });
});

test('suggests the nearest later departure at the end of a peak', () => {
  assert.deepEqual(suggestDepartureShift('08:45 PM', 'CSMT', 'Bhandup'), {
    offsetMinutes: 20, from: 'High', to: 'Low', departureTime: '09:05 PM',
  });
});

test('counter-peak trips are offered Moderate to Low', () => {
  const suggestion = suggestDepartureShift('05:40 PM', 'Bhandup', 'CSMT');
  assert.equal(suggestion?.from, 'Moderate');
  assert.equal(suggestion?.to, 'Low');
  assert.equal(suggestion?.departureTime, '05:25 PM');
});

test('an option exactly 30 minutes away is included and one further away is not', () => {
  assert.equal(suggestDepartureShift('08:29 AM', 'Bhandup', 'CSMT')?.departureTime, '07:59 AM');
  assert.equal(suggestDepartureShift('08:30 AM', 'Bhandup', 'CSMT'), null);
});

test('returns nothing for Low crowd, mid-peak and unreadable times', () => {
  for (const time of ['12:30 PM', '12:05 AM', '08:45 AM', '', 'not-a-time']) {
    assert.equal(suggestDepartureShift(time, 'Bhandup', 'CSMT'), null, time);
  }
});

const levels = (quiet: Record<number, CrowdLevel>) => (minutes: number): CrowdLevel => {
  assert.ok(minutes >= 0 && minutes < 1440, `${minutes} is outside one day`);
  return quiet[minutes] ?? 'High';
};

test('looks across midnight in both directions', () => {
  assert.deepEqual(findNearestLowerCrowd(10, levels({ 1430: 'Moderate' })), { offsetMinutes: -20, from: 'High', to: 'Moderate' });
  assert.deepEqual(findNearestLowerCrowd(1430, levels({ 10: 'Low' })), { offsetMinutes: 20, from: 'High', to: 'Low' });
});

test('a tie goes to the quieter option, then to the earlier one', () => {
  assert.equal(findNearestLowerCrowd(600, levels({ 590: 'Low', 610: 'Low' }))?.offsetMinutes, -10);
  assert.equal(findNearestLowerCrowd(600, levels({ 590: 'Moderate', 610: 'Low' }))?.offsetMinutes, 10);
});

test('a nearer Moderate option wins over a further Low one', () => {
  assert.equal(findNearestLowerCrowd(600, levels({ 595: 'Moderate', 610: 'Low' }))?.offsetMinutes, -5);
});

/** Mounts the planner on Step 2 with App-like state, recalculating schedules when the test asks. */
async function mountStepTwo(initialTime: string, modeFilter: CommuteModeFilter = 'All') {
  const { window } = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true });
  Object.assign(globalThis, { window, document: window.document, Node: window.Node, IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(window.document.getElementById('root')!);
  const noop = () => {};
  const schedulesFor = (time: string) =>
    analyzeCommuteLocal({ origin: 'Bhandup', destination: 'CSMT', departure_time: time, mode: modeFilter }).schedules;
  const state = { travelTime: initialTime, selectedTrip: null as ScheduleRow | null, recalculate: noop };

  function Harness() {
    const [travelTime, setTravelTime] = useState(initialTime);
    const [schedules, setSchedules] = useState(() => schedulesFor(initialTime));
    const [selectedTrip, setSelectedTrip] = useState<ScheduleRow | null>(schedules[1]);
    Object.assign(state, { travelTime, selectedTrip, recalculate: () => setSchedules(schedulesFor(travelTime)) });
    return React.createElement(TripPlannerPanel, {
      origin: 'Bhandup', setOrigin: noop, destination: 'CSMT', setDestination: noop, onSwapStations: noop,
      travelTime, setTravelTime, bufferMinutes: 30, setBufferMinutes: noop, modeFilter, setModeFilter: noop,
      schedules, selectedTrip, onSelectTrip: setSelectedTrip, requestedStep: { step: 2, nonce: 1 }, onLockPlan: noop,
    });
  }

  await act(async () => { root.render(React.createElement(Harness)); });
  const button = (text: string) =>
    [...window.document.querySelectorAll('button')].find((b) => b.textContent!.includes(text));
  return {
    state,
    window,
    card: () => window.document.querySelector('[aria-label="Smart Shift Suggestion"]'),
    button,
    click: (text: string) => act(async () => { button(text)!.click(); }),
    recalculate: () => act(async () => { state.recalculate(); }),
    unmount: () => act(async () => root.unmount()),
  };
}

test('the card shows the time difference and crowd drop, and shifting updates the plan', async () => {
  const planner = await mountStepTwo('08:15 AM');
  assert.match(planner.card()!.textContent!, /-20 min earlier/);
  assert.match(planner.card()!.textContent!, /High →to Low/);
  assert.equal(planner.button('Shift Departure')!.type, 'button');

  await planner.click('Shift Departure');
  assert.equal(planner.state.travelTime, '07:55 AM');
  assert.equal(planner.card(), null);
  assert.match(planner.window.document.activeElement!.textContent!, /Select candidate departure for 07:55 AM/);

  await planner.recalculate();
  assert.equal(planner.state.selectedTrip?.adjustedDeparture, '07:55 AM');

  await planner.click('Lock Trip Plan');
  assert.equal(planner.state.travelTime, '07:55 AM');
  await planner.unmount();
});

test('locking before the new schedules arrive keeps the shifted time', async () => {
  const planner = await mountStepTwo('08:15 AM');
  await planner.click('Shift Departure');
  await planner.click('Lock Trip Plan');
  assert.equal(planner.state.travelTime, '07:55 AM');
  await planner.unmount();
});

test('the card is hidden for Low crowd times and for BEST-only trips', async () => {
  for (const [time, mode] of [['12:30 PM', 'All'], ['08:15 AM', 'BEST']] as const) {
    const planner = await mountStepTwo(time, mode);
    assert.match(planner.window.document.body.textContent!, /Select candidate departure/);
    assert.equal(planner.card(), null, `${time} ${mode}`);
    await planner.unmount();
  }
});
