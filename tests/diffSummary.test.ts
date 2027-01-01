import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { DiffSimulatorView } from '../src/components/DiffSimulatorView';
import {
  formatDiffSummary,
  getBestSkippedStops,
  getRouteOptionDelta,
  getScheduleDelta,
} from '../src/utils/diffSummary';
import type { AnalysisResult, FeederAssessment, RerouteComparison, ScheduleRow } from '../src/types/commute';

const baseSchedule: ScheduleRow = {
  id: 'sch-1',
  mode: 'Train',
  lineOrRoute: 'Fast Local · 1',
  trainType: 'Fast',
  scheduledDeparture: '08:45 AM',
  adjustedDeparture: '08:45 AM',
  durationMins: 45,
  adjustedDurationMins: 45,
  status: 'Available',
  statusNote: 'Scheduled service',
  platformOrFrequency: 'Platform 1',
};

const feeders: FeederAssessment[] = [
  {
    routeNo: '496 Ltd',
    name: 'Bhandup to Sion Circle via LBS Marg',
    serviceType: 'LIMITED',
    status: 'CURTAILED',
    servedStops: ['Bhandup', 'Ghatkopar', 'Kurla'],
    servesTrip: true,
    recommended: false,
    note: 'Curtailed: now runs only to Kurla.',
  },
  {
    routeNo: '398 Ltd',
    name: 'Bhandup Station W to Powai IIT',
    serviceType: 'LIMITED',
    status: 'DIVERTED',
    servedStops: ['Bhandup Station (W)', 'Kanjurmarg', 'Powai IIT Main Gate', 'Hiranandani'],
    diversion: { reason: 'Road repair work', via: 'JVLR / Powai' },
    servesTrip: true,
    recommended: false,
    note: 'Diverted via JVLR / Powai.',
  },
];

function makeResult(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
  return {
    verdict: 'NO IMPACT',
    estimatedDelay: '0 mins',
    matchedCount: 0,
    filteredCount: 0,
    explanation: 'No disruptions',
    alternativeAction: 'Proceed as planned.',
    matchedAlerts: [],
    filteredAlerts: [],
    schedules: [],
    mapAlerts: [],
    timeShifts: [],
    reroutes: [],
    statusPingMessage: { casual: 'ok', formal: 'ok' },
    engineMode: 'Client Preview',
    ...overrides,
  };
}

test('getScheduleDelta detects positive duration delta and leaves unchanged rows quiet', () => {
  assert.deepEqual(getScheduleDelta(baseSchedule), {
    baseDurationMins: 45,
    adjustedDurationMins: 45,
    durationDeltaMins: 0,
    statusPill: null,
    hasChange: false,
  });

  const delayed: ScheduleRow = { ...baseSchedule, adjustedDurationMins: 57, status: 'Delayed' };
  assert.deepEqual(getScheduleDelta(delayed), {
    baseDurationMins: 45,
    adjustedDurationMins: 57,
    durationDeltaMins: 12,
    statusPill: null,
    hasChange: true,
  });
});

test('getScheduleDelta rejects zero, negative, NaN, and Infinity durations and rounds consistently', () => {
  assert.deepEqual(getScheduleDelta({ ...baseSchedule, durationMins: 0, adjustedDurationMins: 10 }), {
    baseDurationMins: null,
    adjustedDurationMins: 10,
    durationDeltaMins: 0,
    statusPill: null,
    hasChange: false,
  });
  assert.deepEqual(getScheduleDelta({ ...baseSchedule, durationMins: -5, adjustedDurationMins: 15 }), {
    baseDurationMins: null,
    adjustedDurationMins: 15,
    durationDeltaMins: 0,
    statusPill: null,
    hasChange: false,
  });
  assert.deepEqual(getScheduleDelta({ ...baseSchedule, durationMins: Number.NaN, adjustedDurationMins: Number.POSITIVE_INFINITY }), {
    baseDurationMins: null,
    adjustedDurationMins: null,
    durationDeltaMins: 0,
    statusPill: null,
    hasChange: false,
  });
  assert.deepEqual(getScheduleDelta({ ...baseSchedule, durationMins: 45.1, adjustedDurationMins: 45.4 }), {
    baseDurationMins: 45,
    adjustedDurationMins: 45,
    durationDeltaMins: 0,
    statusPill: null,
    hasChange: false,
  });
  assert.deepEqual(getScheduleDelta({ ...baseSchedule, durationMins: 45.4, adjustedDurationMins: 46.1 }), {
    baseDurationMins: 45,
    adjustedDurationMins: 46,
    durationDeltaMins: 1,
    statusPill: null,
    hasChange: true,
  });
});

test('getScheduleDelta handles Cancelled and Diverted statuses without duplicate pills', () => {
  const cancelled: ScheduleRow = { ...baseSchedule, adjustedDurationMins: 70, status: 'Cancelled' };
  assert.deepEqual(getScheduleDelta(cancelled), {
    baseDurationMins: 45,
    adjustedDurationMins: 70,
    durationDeltaMins: 25,
    statusPill: 'Cancelled',
    hasChange: true,
  });

  const diverted: ScheduleRow = {
    ...baseSchedule,
    mode: 'BEST',
    status: 'Diverted',
    routeStatus: 'DIVERTED',
  };
  assert.deepEqual(getScheduleDelta(diverted), {
    baseDurationMins: 45,
    adjustedDurationMins: 45,
    durationDeltaMins: 0,
    statusPill: 'Diverted',
    hasChange: true,
  });
});

test('getRouteOptionDelta highlights positive delay, BEST diverted/curtailed, and ignores BEST fields on Train', () => {
  const trainRoute: RerouteComparison = {
    name: 'Fast Local',
    type: 'Train',
    travelTimeMins: 55,
    delayMins: 10,
    disruptionExposure: 'Medium',
    tradeOff: 'Delayed rail option',
    feederRouteNo: '496 Ltd',
    feederStatus: 'CURTAILED',
  };
  assert.deepEqual(getRouteOptionDelta(trainRoute, feeders), {
    delayMins: 10,
    statusPill: null,
    skippedStops: [],
    hasChange: true,
  });

  const divertedBus: RerouteComparison = {
    name: 'BEST bus 398 Ltd',
    type: 'BEST',
    travelTimeMins: 55,
    delayMins: 0,
    disruptionExposure: 'Medium',
    tradeOff: 'Diverted feeder',
    feederRouteNo: '398 Ltd',
    feederStatus: 'DIVERTED',
  };
  assert.deepEqual(getRouteOptionDelta(divertedBus, feeders), {
    delayMins: 0,
    statusPill: 'Rerouted',
    skippedStops: [],
    hasChange: true,
  });

  const curtailedBus: RerouteComparison = {
    name: 'BEST bus 496 Ltd',
    type: 'BEST',
    travelTimeMins: 50,
    delayMins: 0,
    disruptionExposure: 'Low',
    tradeOff: 'Curtailed feeder',
    feederRouteNo: '496 Ltd',
    feederStatus: 'CURTAILED',
  };
  assert.deepEqual(getRouteOptionDelta(curtailedBus, feeders), {
    delayMins: 0,
    statusPill: 'Curtailed',
    skippedStops: ['Sion Circle'],
    hasChange: true,
  });
});

test('getBestSkippedStops derives unserved stops only for curtailed BEST routes and handles malformed servedStops', () => {
  assert.deepEqual(getBestSkippedStops('496 Ltd', feeders), ['Sion Circle']);
  assert.deepEqual(getBestSkippedStops('398 Ltd', feeders), []);
  assert.deepEqual(getBestSkippedStops('unknown', feeders), []);
  assert.deepEqual(getBestSkippedStops(undefined, feeders), []);
  assert.deepEqual(getBestSkippedStops('496 Ltd', undefined), []);

  const missingStops = [{ ...feeders[0], servedStops: undefined as unknown as string[] }];
  assert.deepEqual(getBestSkippedStops('496 Ltd', missingStops), []);

  const malformedStops = [{
    ...feeders[0],
    servedStops: ['  bhandup ', null, 123, 'GHATKOPAR', 'kurla'] as unknown as string[],
  }];
  assert.deepEqual(getBestSkippedStops('496 Ltd', malformedStops), ['Sion Circle']);
});

test('formatDiffSummary outputs live before/after deltas without duplicate skipped stops or unavailable fields', () => {
  const result = makeResult({
    verdict: 'REROUTE NEEDED',
    estimatedDelay: '+25m',
    matchedCount: 2,
    reroutes: [
      {
        name: 'Fast Local',
        type: 'Train',
        travelTimeMins: 55,
        delayMins: 10,
        disruptionExposure: 'Medium',
        tradeOff: 'Delayed',
      },
      {
        name: 'BEST bus 398 Ltd',
        type: 'BEST',
        travelTimeMins: 55,
        delayMins: 0,
        disruptionExposure: 'Medium',
        tradeOff: 'Diverted',
        feederRouteNo: '398 Ltd',
        feederStatus: 'DIVERTED',
      },
      {
        name: 'BEST bus 496 Ltd',
        type: 'BEST',
        travelTimeMins: 50,
        delayMins: 0,
        disruptionExposure: 'Low',
        tradeOff: 'Curtailed',
        feederRouteNo: '496 Ltd',
        feederStatus: 'CURTAILED',
      },
    ],
    schedules: [
      baseSchedule,
      { ...baseSchedule, id: 'sch-2', lineOrRoute: 'Slow Local · 2', durationMins: 45.4, adjustedDurationMins: 70.2, status: 'Cancelled' },
    ],
    feederRoutes: feeders,
  });

  const summary = formatDiffSummary(result, 'Bhandup', 'CSMT');
  assert.ok(summary.includes('DISRUPTION DIFF SUMMARY'));
  assert.ok(summary.includes('Route: Bhandup → CSMT'));
  assert.ok(summary.includes('Verdict: REROUTE NEEDED'));
  assert.ok(summary.includes('Estimated delay: +25m'));
  assert.ok(summary.includes('Matched disruptions: 2'));
  assert.ok(summary.includes('- Fast Local: +10m'));
  assert.ok(summary.includes('- BEST bus 398 Ltd: Rerouted'));
  assert.ok(summary.includes('- BEST bus 496 Ltd: Curtailed'));
  assert.ok(!summary.includes('Skipped: Sion Circle'));
  assert.ok(summary.includes('- Slow Local · 2: 45m → 70m (+25m), Cancelled'));
  assert.ok(!summary.includes('Fast Local · 1'));
  assert.equal(summary.split('Sion Circle').length - 1, 1);

  const empty = formatDiffSummary(makeResult({ estimatedDelay: '' }), '', '');
  assert.ok(!empty.includes('Route:'));
  assert.ok(!empty.includes('Estimated delay:'));
  assert.ok(empty.includes('No route or schedule deltas detected.'));
});

test('DiffSimulatorView renders delta pills, muted unchanged items, safe missing duration, and Copy Diff Summary button', () => {
  const html = renderToStaticMarkup(
    React.createElement(DiffSimulatorView, {
      analysisResult: makeResult({
        verdict: 'REROUTE NEEDED',
        estimatedDelay: '+12m',
        matchedCount: 1,
        reroutes: [
          {
            name: 'Fast Local',
            type: 'Train',
            travelTimeMins: 57,
            delayMins: 12,
            disruptionExposure: 'Medium',
            tradeOff: 'Delayed',
          },
          {
            name: 'BEST bus 496 Ltd',
            type: 'BEST',
            travelTimeMins: 50,
            delayMins: 0,
            disruptionExposure: 'Low',
            tradeOff: 'Curtailed',
            feederRouteNo: '496 Ltd',
            feederStatus: 'CURTAILED',
          },
          {
            name: 'Clear Route',
            type: 'Train',
            travelTimeMins: 40,
            delayMins: 0,
            disruptionExposure: 'None',
            tradeOff: 'Normal',
          },
        ],
        schedules: [
          baseSchedule,
          { ...baseSchedule, id: 'sch-2', lineOrRoute: 'Slow Local · 2', durationMins: 45.4, adjustedDurationMins: 70.2, status: 'Cancelled' },
          { ...baseSchedule, id: 'sch-3', lineOrRoute: 'Bad Duration', durationMins: Number.NaN, adjustedDurationMins: Number.NaN },
        ],
        feederRoutes: feeders,
      }),
      selectedTimeShift: null,
      onSelectTimeShift: () => {},
      onUseBestTimeShiftInPing: () => {},
      origin: 'Bhandup',
      destination: 'CSMT',
      departureTime: '08:45 AM',
    }),
  );

  assert.ok(html.includes('Copy Diff Summary'));
  assert.ok(html.includes('+12m'));
  assert.ok(html.includes('Curtailed'));
  assert.ok(html.includes('Skipped: Sion Circle'));
  assert.ok(html.includes('Unchanged'));
  assert.ok(html.includes('45m → 70m'));
  assert.ok(html.includes('Cancelled'));
  assert.ok(!html.includes('NaNm'));
  assert.ok(!html.includes('undefinedm'));
  assert.ok(html.includes('>—<'));
});

test('rapid Copy Diff Summary clicks ignore stale promise resolution', async (t) => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true });
  const { window } = dom;
  const origWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const origDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const origNode = Object.getOwnPropertyDescriptor(globalThis, 'Node');
  const origNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const origActEnv = Object.getOwnPropertyDescriptor(globalThis, 'IS_REACT_ACT_ENVIRONMENT');

  const pending: Array<{ resolve: () => void; reject: (err: Error) => void }> = [];
  const mockClipboard = {
    writeText: () =>
      new Promise<void>((resolve, reject) => {
        pending.push({ resolve, reject });
      }),
  };

  Object.defineProperty(globalThis, 'window', { value: window, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'document', { value: window.document, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'Node', { value: window.Node, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'navigator', {
    value: { userAgent: window.navigator.userAgent, clipboard: mockClipboard },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true, writable: true });

  t.after(() => {
    const restore = (key: string, desc: PropertyDescriptor | undefined) => {
      if (desc) Object.defineProperty(globalThis, key, desc);
      else Reflect.deleteProperty(globalThis, key);
    };
    restore('window', origWindow);
    restore('document', origDocument);
    restore('Node', origNode);
    restore('navigator', origNavigator);
    restore('IS_REACT_ACT_ENVIRONMENT', origActEnv);
  });

  const { createRoot } = await import('react-dom/client');
  const root = createRoot(window.document.getElementById('root')!);
  await act(async () => {
    root.render(
      React.createElement(DiffSimulatorView, {
        analysisResult: makeResult({ verdict: 'REROUTE NEEDED', estimatedDelay: '+12m', matchedCount: 1 }),
        selectedTimeShift: null,
        onSelectTimeShift: () => {},
        onUseBestTimeShiftInPing: () => {},
        origin: 'Bhandup',
        destination: 'CSMT',
        departureTime: '08:45 AM',
      }),
    );
  });

  const copyBtn = [...window.document.querySelectorAll('button')].find((b) =>
    b.textContent?.includes('Copy Diff Summary'),
  )!;

  // Trigger two rapid copy requests
  await act(async () => { copyBtn.click(); });
  await act(async () => { copyBtn.click(); });
  assert.equal(pending.length, 2);

  // Second request succeeds first
  await act(async () => { pending[1].resolve(); });
  assert.match(copyBtn.textContent!, /Copied!/);
  assert.equal(window.document.querySelector('[role="alert"]'), null);

  // Stale first request fails later — must NOT overwrite newer "Copied!" state
  await act(async () => { pending[0].reject(new Error('stale failure')); });
  assert.match(copyBtn.textContent!, /Copied!/);
  assert.equal(window.document.querySelector('[role="alert"]'), null);

  await act(async () => root.unmount());
});
