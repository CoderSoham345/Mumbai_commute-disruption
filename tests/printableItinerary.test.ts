import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import { TripPlannerPanel } from '../src/components/TripPlannerPanel';
import type { ScheduleRow } from '../src/types/commute';

const SAMPLE_TRIP: ScheduleRow = {
  id: 'best-398',
  mode: 'BEST',
  lineOrRoute: '398 Ltd (Bhandup to Powai)',
  scheduledDeparture: '09:00 AM',
  adjustedDeparture: '09:08 AM',
  durationMins: 30,
  adjustedDurationMins: 38,
  status: 'Delayed',
  statusNote: 'Peak-hour traffic along LBS Marg',
  platformOrFrequency: 'Every 15 mins',
  stopByStop: [
    { station: 'Bhandup Station (W)', timeOffsetMins: 0 },
    { station: 'Kanjurmarg', timeOffsetMins: 14 },
    { station: 'Powai IIT Main Gate', timeOffsetMins: 38 },
  ],
};

async function mountStep3(
  selectedTrip: ScheduleRow | null,
  options: {
    origin?: string;
    destination?: string;
    weatherMode?: 'normal' | 'light_rain' | 'heavy_rain';
  } = {},
) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true });
  const { window } = dom;
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    Node: globalThis.Node,
    navigator: globalThis.navigator,
    act: (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT,
  };

  let printCalls = 0;
  Object.defineProperty(window, 'print', {
    configurable: true,
    value: () => {
      printCalls += 1;
    },
  });

  Object.assign(globalThis, {
    window,
    document: window.document,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { userAgent: window.navigator.userAgent },
  });

  const { createRoot } = await import('react-dom/client');
  const container = window.document.getElementById('root')!;
  const root = createRoot(container);
  const noop = () => {};

  const render = async (
    trip: ScheduleRow | null,
    weatherMode = options.weatherMode ?? 'normal',
    origin = options.origin ?? 'Bhandup Station (W)',
    destination = options.destination ?? 'Powai IIT Main Gate',
    travelTime = trip?.adjustedDeparture ?? '09:08 AM',
  ) => {
    await act(async () => {
      root.render(
        React.createElement(TripPlannerPanel, {
        origin,
        setOrigin: noop,
        destination,
        setDestination: noop,
        onSwapStations: noop,
        travelTime,
        setTravelTime: noop,
        bufferMinutes: 30,
        setBufferMinutes: noop,
        modeFilter: 'BEST',
        setModeFilter: noop,
        schedules: trip ? [trip] : [],
        selectedTrip: trip,
        onSelectTrip: noop,
        requestedStep: { step: 3, nonce: 1 },
        onStepRequestHandled: noop,
        onLockPlan: noop,
        weatherMode,
      }),
      );
    });
  };
  await render(selectedTrip);

  const cleanup = async () => {
    await act(async () => {
      root.unmount();
    });
    globalThis.window = previous.window;
    globalThis.document = previous.document;
    globalThis.Node = previous.Node;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: previous.navigator,
    });
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = previous.act;
    window.close();
  };

  return { container, getPrintCalls: () => printCalls, render, cleanup };
}

test('Step 3 renders Print / Save as PDF button, triggers window.print(), and shows real trip data', async () => {
  const { container, getPrintCalls, cleanup } = await mountStep3(SAMPLE_TRIP);
  try {
    const printBtn = [...container.querySelectorAll('button')].find((btn) =>
      btn.textContent?.includes('Print / Save as PDF'),
    );
    assert.ok(printBtn, 'expected Print / Save as PDF button in Step 3');
    assert.equal(printBtn.type, 'button');
    assert.ok(printBtn.closest('.print\\:hidden'), 'expected print button container to be hidden when printing');

    await act(async () => {
      printBtn.click();
    });
    assert.equal(getPrintCalls(), 1);

    const itinerary = container.querySelector('.printable-itinerary');
    assert.ok(itinerary, 'expected printable itinerary container');

    const text = itinerary.textContent ?? '';
    assert.match(text, /AURA Commute Intelligence/);
    assert.match(text, /COMMUTE ITINERARY/);
    assert.match(text, /Bhandup Station \(W\)/);
    assert.match(text, /Powai IIT Main Gate/);
    assert.match(text, /Planned Departure/);
    assert.match(text, /398 Ltd \(Bhandup to Powai\)/);
    assert.match(text, /BEST/);
    assert.match(text, /Every 15 mins/);
    assert.match(text, /Peak-hour traffic along LBS Marg/);
    assert.match(text, /09:08 AM/);
    assert.match(text, /Scheduled 09:00 AM/);
    assert.match(text, /38 mins/);
    assert.match(text, /Scheduled 30 mins/);
    assert.match(text, /Kanjurmarg/);
    assert.match(text, /\+14 min/);
    assert.match(text, /Generated by AURA Commute Intelligence/);
    assert.doesNotMatch(text, /QR|booking reference|ticket number|confirmation id/i);
  } finally {
    await cleanup();
  }
});

test('Step 3 handles missing selectedTrip gracefully in printable layout', async () => {
  const { container, getPrintCalls, cleanup } = await mountStep3(null);
  try {
    const itinerary = container.querySelector('.printable-itinerary');
    assert.ok(itinerary);
    const text = itinerary.textContent ?? '';
    assert.match(text, /AURA Commute Intelligence/);
    assert.match(text, /COMMUTE ITINERARY/);
    assert.match(text, /No specific service selected/);
    assert.match(text, /Generated by AURA Commute Intelligence/);

    const printBtn = [...container.querySelectorAll('button')].find((btn) =>
      btn.textContent?.includes('Print / Save as PDF'),
    );
    assert.ok(printBtn);
    await act(async () => {
      printBtn.click();
    });
    assert.equal(getPrintCalls(), 1);
  } finally {
    await cleanup();
  }
});

test('Step 3 shows selected-route transfer breakdown and recalculates for weather changes', async () => {
  const railTrip: ScheduleRow = {
    ...SAMPLE_TRIP,
    id: 'train-central-western',
    mode: 'Train',
    lineOrRoute: 'Fast Local',
    adjustedDeparture: '09:00 AM',
    durationMins: 45,
    adjustedDurationMins: 45,
  };
  const { container, render, cleanup } = await mountStep3(railTrip, {
    origin: 'Bhandup',
    destination: 'Andheri',
  });
  try {
    let breakdown = container.querySelector('[aria-label="Transfer Breakdown"]');
    assert.ok(breakdown);
    assert.match(breakdown.textContent ?? '', /Dadar/);
    assert.match(breakdown.textContent ?? '', /Central → Western/);
    assert.match(breakdown.textContent ?? '', /\+1 min crowd/);
    assert.match(breakdown.textContent ?? '', /\+2 min peak/);
    assert.match(breakdown.textContent ?? '', /Base walking time: 10 min/);
    assert.match(
      breakdown.textContent ?? '',
      /not a confirmed train itinerary/,
    );
    assert.match(breakdown.textContent ?? '', /Overall journey ETA \(ride \+ transfers\)/);
    assert.match(breakdown.textContent ?? '', /58 mins/);
    assert.match(
      container.querySelector('[aria-label="Selected service details"]')?.textContent ?? '',
      /45 mins/,
    );
    assert.equal(railTrip.adjustedDurationMins, 45);

    await render(railTrip, 'heavy_rain', 'Bhandup', 'Andheri');
    breakdown = container.querySelector('[aria-label="Transfer Breakdown"]');
    assert.ok(breakdown);
    assert.match(breakdown.textContent ?? '', /\+2 min weather/);
    assert.match(breakdown.textContent ?? '', /60 mins/);

    await render(railTrip, 'normal', 'Bhandup', 'Andheri', '01:00 PM');
    breakdown = container.querySelector('[aria-label="Transfer Breakdown"]');
    assert.ok(breakdown);
    assert.doesNotMatch(breakdown.textContent ?? '', /\+1 min crowd|\+2 min peak/);
    assert.match(breakdown.textContent ?? '', /55 mins/);
    assert.match(breakdown.textContent ?? '', /arrival approx\. 01:55 PM/);

    await render(railTrip, 'normal', 'Bhandup', 'Kurla');
    assert.equal(
      container.querySelector('[aria-label="Transfer Breakdown"]'),
      null,
    );
  } finally {
    await cleanup();
  }
});

test('Step 3 follows the selected route path instead of choosing a different endpoint path', async () => {
  const railTrip: ScheduleRow = {
    ...SAMPLE_TRIP,
    id: 'train-central-metro-western',
    mode: 'Train',
    adjustedDeparture: '01:00 PM',
    adjustedDurationMins: 45,
    routePath: {
      origin: 'Bhandup',
      destination: 'Borivali',
      corridors: ['Central', 'Metro Line 1', 'Western'],
      hubs: ['Ghatkopar', 'Andheri'],
      provenance: 'confirmed',
    },
  };
  const { container, render, cleanup } = await mountStep3(railTrip, {
    origin: 'Bhandup',
    destination: 'Borivali',
  });
  try {
    const breakdown = container.querySelector('[aria-label="Transfer Breakdown"]');
    assert.ok(breakdown);
    assert.match(breakdown.textContent ?? '', /Ghatkopar/);
    assert.match(breakdown.textContent ?? '', /Andheri/);
    assert.match(breakdown.textContent ?? '', /Central → Metro Line 1/);
    assert.match(breakdown.textContent ?? '', /Metro Line 1 → Western/);
    assert.match(breakdown.textContent ?? '', /59 mins/);
    assert.match(breakdown.textContent ?? '', /confirmed service route metadata/);

    await render(
      { ...railTrip, routePath: undefined },
      'normal',
      'Bhandup',
      'Borivali',
      '01:00 PM',
    );
    const inferredBreakdown = container.querySelector('[aria-label="Transfer Breakdown"]');
    assert.ok(inferredBreakdown);
    assert.match(inferredBreakdown.textContent ?? '', /Dadar/);
    assert.match(inferredBreakdown.textContent ?? '', /55 mins/);
    assert.match(inferredBreakdown.textContent ?? '', /not a confirmed train itinerary/);
  } finally {
    await cleanup();
  }
});

test('Step 3 omits transfer details for a same-corridor rail journey', async () => {
  const railTrip: ScheduleRow = {
    ...SAMPLE_TRIP,
    id: 'train-same-corridor',
    mode: 'Train',
    adjustedDurationMins: 45,
  };
  const { container, cleanup } = await mountStep3(railTrip, {
    origin: 'Bhandup',
    destination: 'Kurla',
  });
  try {
    assert.equal(
      container.querySelector('[aria-label="Transfer Breakdown"]'),
      null,
    );
  } finally {
    await cleanup();
  }
});
