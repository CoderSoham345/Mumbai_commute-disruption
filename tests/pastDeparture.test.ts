import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import React, { act, useState } from 'react';
import { JSDOM } from 'jsdom';
import { analyzeCommuteLocal } from '../src/services/commuteAnalyzer';
import { ShareCalendarExport } from '../src/components/SimulatorVerdictPanel';
import { TripPlannerPanel } from '../src/components/TripPlannerPanel';
import type { AnalysisResult } from '../src/types/commute';

const FIXED_NOW = new Date('2026-12-03T05:00:00Z'); // 10:30 AM IST
const timestamps = (ics: string) => {
  const start = /^DTSTART;TZID=Asia\/Kolkata:(\d{8}T\d{6})\r?$/m.exec(ics)?.[1];
  assert.ok(start, 'expected DTSTART in Asia/Kolkata');
  return start;
};

const renderWithDom = async (element: React.ReactElement) => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true });
  const { window } = dom;
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    Node: globalThis.Node,
    IS_REACT_ACT_ENVIRONMENT: (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT,
  };
  Object.assign(globalThis, { window, document: window.document, Node: window.Node, IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(window.document.getElementById('root')!);
  await act(async () => root.render(element));
  return {
    window,
    unmount: async () => {
      await act(async () => root.unmount());
      Object.assign(globalThis, previous);
      window.close();
    },
  };
};

test('ShareCalendarExport shifts a past departure to tomorrow in the .ics calendar file', async () => {
  mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  let downloaded: Blob | undefined;
  URL.createObjectURL = (blob) => {
    assert.ok(blob instanceof Blob);
    downloaded = blob;
    return 'blob:test';
  };
  URL.revokeObjectURL = () => {};
  const result = analyzeCommuteLocal({ origin: 'Bhandup', destination: 'CSMT', departure_time: '07:00', buffer_minutes: 30, mode: 'All' });
  const shift = result.timeShifts.find(option => option.offsetMinutes === 0)!;
  assert.equal(shift.departureTime, '07:00 AM');
  // Past-time analysis stays available for intentional simulation.
  assert.ok(result.timeShifts.length > 0);
  assert.ok(result.schedules.length > 0);

  try {
    const { window, unmount } = await renderWithDom(
      React.createElement(ShareCalendarExport, {
        analysisResult: result as AnalysisResult,
        origin: 'Bhandup',
        destination: 'CSMT',
        selectedTimeShift: shift,
        departureTime: '07:00',
      }),
    );
    const originalClick = window.HTMLAnchorElement.prototype.click;
    window.HTMLAnchorElement.prototype.click = () => {};

    const findButton = (text: string) =>
      Array.from(window.document.querySelectorAll('button')).find(button => button.textContent?.includes(text));
    assert.ok(findButton('Shift to tomorrow'), 'past-time pill should offer shifting to tomorrow');
    assert.ok(findButton('Reset to now'), 'past-time pill should offer resetting to now');

    const exportButton = findButton('Export .ics')!;
    // Unresolved past export never emits a past event.
    await act(async () => exportButton.click());
    assert.equal(timestamps(await downloaded!.text()), '20261204T070000');
    downloaded = undefined;

    await act(async () => findButton('Shift to tomorrow')!.click());
    assert.match(window.document.body.textContent ?? '', /Scheduled for tomorrow \(2026-12-04\) at 07:00 AM IST/);
    await act(async () => exportButton.click());
    assert.equal(timestamps(await downloaded!.text()), '20261204T070000');
    downloaded = undefined;

    await act(async () => findButton('Reset to now')!.click());
    await act(async () => exportButton.click());
    assert.equal(timestamps(await downloaded!.text()), '20261203T103000');

    window.HTMLAnchorElement.prototype.click = originalClick;
    await unmount();
  } finally {
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
    mock.timers.reset();
  }
});

test('TripPlannerPanel shows the past-time pill and applies shift and reset actions', async () => {
  mock.timers.enable({ apis: ['Date'], now: FIXED_NOW });
  const noop = () => {};
  const Harness = () => {
    const [travelTime, setTravelTime] = useState('07:00 AM');
    return React.createElement(TripPlannerPanel, {
      origin: 'Bhandup',
      setOrigin: noop,
      destination: 'CSMT',
      setDestination: noop,
      onSwapStations: noop,
      travelTime,
      setTravelTime,
      bufferMinutes: 30,
      setBufferMinutes: noop,
      modeFilter: 'All',
      setModeFilter: noop,
      schedules: [],
      selectedTrip: null,
      onSelectTrip: noop,
      onLockPlan: noop,
    });
  };

  try {
    const { window, unmount } = await renderWithDom(React.createElement(Harness));
    const findButton = (text: string) =>
      Array.from(window.document.querySelectorAll('button')).find(button => button.textContent?.includes(text));
    assert.match(window.document.body.textContent ?? '', /07:00 AM has already passed today in Mumbai \(IST\)/);
    await act(async () => findButton('Shift to tomorrow')!.click());
    assert.match(window.document.body.textContent ?? '', /Scheduled for tomorrow \(2026-12-04\) at 07:00 AM IST/);
    await act(async () => findButton('Reset to now')!.click());
    assert.match(window.document.body.textContent ?? '', /10:30 AM/);
    assert.doesNotMatch(window.document.body.textContent ?? '', /has already passed today/);
    await unmount();
  } finally {
    mock.timers.reset();
  }
});
