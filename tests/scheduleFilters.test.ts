import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import {
  SchedulesView,
  filterSchedules,
  getTripDirectionLabel,
  type ScheduleFilterState,
} from '../src/components/SchedulesView';
import { TripPlannerPanel } from '../src/components/TripPlannerPanel';
import { getScheduleMetadataTags } from '../src/components/TrainMetadataBadges';
import type { ScheduleRow } from '../src/types/commute';

const defaults: ScheduleFilterState = {
  searchQuery: '',
  serviceFilter: 'All',
  trackFilter: 'All',
  directionFilter: 'All',
  crowdFilter: 'All',
};

const sampleSchedules: ScheduleRow[] = [
  {
    id: 't-fast',
    mode: 'Train',
    lineOrRoute: 'Fast Local · 1',
    trainType: 'Fast',
    scheduledDeparture: '08:45 AM',
    adjustedDeparture: '08:45 AM',
    durationMins: 45,
    adjustedDurationMins: 45,
    status: 'Available',
    statusNote: 'Scheduled service',
    platformOrFrequency: 'Platform 2',
  },
  {
    id: 't-slow',
    mode: 'Train',
    lineOrRoute: 'Slow Local · 2',
    trainType: 'Slow',
    scheduledDeparture: '12:30 PM',
    adjustedDeparture: '12:35 PM',
    durationMins: 50,
    adjustedDurationMins: 55,
    status: 'Delayed',
    statusNote: 'Minor delay expected',
    platformOrFrequency: 'Platform 1',
  },
  {
    id: 't-semi',
    mode: 'Train',
    lineOrRoute: 'Semi-Fast Special',
    scheduledDeparture: '06:00 PM',
    adjustedDeparture: '06:00 PM',
    durationMins: 48,
    adjustedDurationMins: 48,
    status: 'Available',
    statusNote: 'Evening service',
    platformOrFrequency: 'Platform 3',
  },
  {
    id: 'b-398',
    mode: 'BEST',
    lineOrRoute: '398 Ltd Fast Express',
    scheduledDeparture: '09:00 AM',
    adjustedDeparture: '09:00 AM',
    durationMins: 35,
    adjustedDurationMins: 35,
    status: 'Diverted',
    statusNote: 'Diverted via JVLR',
    serviceType: 'LIMITED',
    platformOrFrequency: 'Every 12 mins',
  },
];

async function mount<P extends object>(
  component: React.FC<P>,
  props: P,
) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true });
  const { window } = dom;
  Object.assign(globalThis, {
    window,
    document: window.document,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(window.document.getElementById('root')!);
  await act(async () => {
    root.render(React.createElement(component, props));
  });
  return {
    window,
    document: window.document,
    unmount: () => act(async () => root.unmount()),
  };
}

test('search matches service name, departure time, platform/frequency, and status case-insensitively', () => {
  assert.deepEqual(
    filterSchedules(sampleSchedules, { ...defaults, searchQuery: 'fast local' }, 'Bhandup', 'CSMT').map((r) => r.id),
    ['t-fast'],
  );
  assert.deepEqual(
    filterSchedules(sampleSchedules, { ...defaults, searchQuery: '12:35 pm' }, 'Bhandup', 'CSMT').map((r) => r.id),
    ['t-slow'],
  );
  assert.deepEqual(
    filterSchedules(sampleSchedules, { ...defaults, searchQuery: 'every 12 mins' }, 'Bhandup', 'CSMT').map((r) => r.id),
    ['b-398'],
  );
  assert.deepEqual(
    filterSchedules(sampleSchedules, { ...defaults, searchQuery: 'DIVERTED' }, 'Bhandup', 'CSMT').map((r) => r.id),
    ['b-398'],
  );
});

test('track filter prefers trainType, safely falls back to route name, and excludes BEST buses', () => {
  assert.deepEqual(
    filterSchedules(sampleSchedules, { ...defaults, trackFilter: 'Fast' }, 'Bhandup', 'CSMT').map((r) => r.id),
    ['t-fast'],
  );
  assert.deepEqual(
    filterSchedules(sampleSchedules, { ...defaults, trackFilter: 'Slow' }, 'Bhandup', 'CSMT').map((r) => r.id),
    ['t-slow'],
  );
});

test('direction filter maps unambiguous corridors to Up/Down and avoids guessing on ambiguous corridors', () => {
  assert.equal(getTripDirectionLabel('Bhandup', 'CSMT'), 'Up');
  assert.equal(getTripDirectionLabel('CSMT', 'Bhandup'), 'Down');
  assert.equal(getTripDirectionLabel('CSMT', 'Kurla'), null);

  assert.deepEqual(
    filterSchedules(sampleSchedules, { ...defaults, directionFilter: 'Up' }, 'Bhandup', 'CSMT').map((r) => r.id),
    ['t-fast', 't-slow', 't-semi'],
  );
  assert.deepEqual(
    filterSchedules(sampleSchedules, { ...defaults, directionFilter: 'Down' }, 'Bhandup', 'CSMT'),
    [],
  );
  assert.deepEqual(
    filterSchedules(sampleSchedules, { ...defaults, directionFilter: 'Down' }, 'CSMT', 'Bhandup').map((r) => r.id),
    ['t-fast', 't-slow', 't-semi'],
  );
  assert.deepEqual(
    filterSchedules(sampleSchedules, { ...defaults, directionFilter: 'Up' }, 'CSMT', 'Kurla'),
    [],
  );
});

test('crowd filter uses estimateCrowdComfort and combines cleanly with other filters', () => {
  assert.deepEqual(
    filterSchedules(sampleSchedules, { ...defaults, crowdFilter: 'High' }, 'Bhandup', 'CSMT').map((r) => r.id),
    ['t-fast'],
  );
  assert.deepEqual(
    filterSchedules(sampleSchedules, { ...defaults, crowdFilter: 'Low' }, 'Bhandup', 'CSMT').map((r) => r.id),
    ['t-slow'],
  );
  assert.deepEqual(
    filterSchedules(
      sampleSchedules,
      {
        searchQuery: 'platform',
        serviceFilter: 'Train',
        trackFilter: 'Slow',
        directionFilter: 'Up',
        crowdFilter: 'Low',
      },
      'Bhandup',
      'CSMT',
    ).map((r) => r.id),
    ['t-slow'],
  );
});

test('High crowd filter returns no rows on the weekend timetable', () => {
  assert.deepEqual(
    filterSchedules(sampleSchedules, { ...defaults, crowdFilter: 'High', serviceDay: 'weekend' }, 'Bhandup', 'CSMT'),
    [],
  );
});

test('Sunday opens on the weekend timetable and Weekday switches it back', async () => {
  const { document, unmount } = await mount(SchedulesView, {
    schedules: sampleSchedules,
    origin: 'Bhandup',
    destination: 'CSMT',
    travelTime: '08:45 AM',
    now: new Date(2027, 0, 3), // Sunday
  });
  const getButton = (label: string) =>
    [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!;

  assert.equal(getButton('Weekend & Holiday').getAttribute('aria-pressed'), 'true');
  assert.match(document.body.textContent!, /Sunday mega blocks/);
  assert.match(document.body.textContent!, /Every 18 mins/);
  assert.doesNotMatch(document.body.textContent!, /High Crowd/);

  await act(async () => { getButton('Weekday').click(); });
  assert.equal(getButton('Weekday').getAttribute('aria-pressed'), 'true');
  assert.doesNotMatch(document.body.textContent!, /Sunday mega blocks/);
  assert.match(document.body.textContent!, /Every 12 mins/);
  assert.match(document.body.textContent!, /High Crowd/);

  await unmount();
});

test('Monday opens on the weekday timetable, and changing the day does not enable Clear Filters', async () => {
  const { document, unmount } = await mount(SchedulesView, {
    schedules: sampleSchedules,
    origin: 'Bhandup',
    destination: 'CSMT',
    travelTime: '08:45 AM',
    now: new Date(2027, 0, 4), // Monday
  });
  const getButton = (label: string) =>
    [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!;

  assert.equal(getButton('Weekday').getAttribute('aria-pressed'), 'true');
  assert.doesNotMatch(document.body.textContent!, /Sunday mega blocks/);

  await act(async () => { getButton('Weekend & Holiday').click(); });
  assert.equal(getButton('Weekend & Holiday').getAttribute('aria-pressed'), 'true');
  assert.equal(getButton('Clear Filters').disabled, true);

  await unmount();
});

test('SchedulesView supports interactive filtering, Clear Filters, result count, and empty state', async () => {
  const selected: ScheduleRow[] = [];
  const { window, document, unmount } = await mount(SchedulesView, {
    schedules: sampleSchedules,
    origin: 'Bhandup',
    destination: 'CSMT',
    travelTime: '08:45 AM',
    onSelectSchedule: (row) => selected.push(row),
  });

  const getButton = (label: string) =>
    [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!;

  assert.match(document.body.textContent!, /4 results/);
  assert.equal(getButton('Clear Filters').disabled, true);

  // Narrow with service + track + search filters
  await act(async () => { getButton('Suburban Trains').click(); });
  await act(async () => { getButton('Fast').click(); });
  assert.equal(getButton('Suburban Trains').getAttribute('aria-pressed'), 'true');
  assert.equal(getButton('Fast').getAttribute('aria-pressed'), 'true');
  assert.match(document.body.textContent!, /1 result/);
  assert.equal(getButton('Clear Filters').disabled, false);

  // Click service button inside row — invokes onSelectSchedule once (no double bubble)
  await act(async () => { getButton('Fast Local · 1').click(); });
  assert.equal(selected.length, 1);
  assert.equal(selected[0].id, 't-fast');

  // Search to zero results -> empty state
  const search = document.querySelector<HTMLInputElement>('#schedule-search')!;
  const valueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
  await act(async () => {
    valueSetter.call(search, 'nonexistent-service');
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  assert.match(document.body.textContent!, /0 results/);
  assert.match(document.body.textContent!, /No schedules match your current search and filters\./);

  // Clear Filters resets search and all filter groups including serviceFilter
  await act(async () => { getButton('Clear Filters').click(); });
  assert.equal(search.value, '');
  assert.equal(getButton('All Services').getAttribute('aria-pressed'), 'true');
  assert.equal(getButton('Clear Filters').disabled, true);
  assert.match(document.body.textContent!, /4 results/);

  await unmount();
});

test('TripPlannerPanel stays on Step 1 without requestedStep and jumps to Step 3 when explicitly requested', async () => {
  const noop = () => {};
  let handled = 0;

  const first = await mount(TripPlannerPanel, {
    origin: 'Bhandup',
    setOrigin: noop,
    destination: 'CSMT',
    setDestination: noop,
    onSwapStations: noop,
    travelTime: '08:45 AM',
    setTravelTime: noop,
    bufferMinutes: 30,
    setBufferMinutes: noop,
    modeFilter: 'All',
    setModeFilter: noop,
    schedules: sampleSchedules,
    selectedTrip: sampleSchedules[0],
    onSelectTrip: noop,
    onLockPlan: noop,
  });
  assert.match(first.document.body.textContent!, /Next: Choose Your Ride/);
  await first.unmount();

  const second = await mount(TripPlannerPanel, {
    origin: 'Bhandup',
    setOrigin: noop,
    destination: 'CSMT',
    setDestination: noop,
    onSwapStations: noop,
    travelTime: '08:45 AM',
    setTravelTime: noop,
    bufferMinutes: 30,
    setBufferMinutes: noop,
    modeFilter: 'All',
    setModeFilter: noop,
    schedules: sampleSchedules,
    selectedTrip: sampleSchedules[0],
    onSelectTrip: noop,
    onLockPlan: noop,
    requestedStep: { step: 3, nonce: 1 },
    onStepRequestHandled: () => { handled += 1; },
  });
  assert.match(second.document.body.textContent!, /Trip Plan Locked Successfully!/);
  assert.match(second.document.body.textContent!, /Fast Local · 1/);
  assert.equal(handled, 1);
  await second.unmount();
});

test('two consecutive schedule selections with cleared requests both open Step 3', async () => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true });
  const { window } = dom;
  Object.assign(globalThis, {
    window,
    document: window.document,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(window.document.getElementById('root')!);
  const noop = () => {};
  let handled = 0;

  const renderPanel = async (
    selectedTrip: ScheduleRow,
    requestedStep: { step: number; nonce: number } | null,
  ) => {
    await act(async () => {
      root.render(
        React.createElement(TripPlannerPanel, {
          origin: 'Bhandup',
          setOrigin: noop,
          destination: 'CSMT',
          setDestination: noop,
          onSwapStations: noop,
          travelTime: selectedTrip.adjustedDeparture,
          setTravelTime: noop,
          bufferMinutes: 30,
          setBufferMinutes: noop,
          modeFilter: 'All',
          setModeFilter: noop,
          schedules: sampleSchedules,
          selectedTrip,
          onSelectTrip: noop,
          onLockPlan: noop,
          requestedStep,
          onStepRequestHandled: () => { handled += 1; },
        }),
      );
    });
  };

  // First selection (nonce 1) opens Step 3, then request is cleared to null
  await renderPanel(sampleSchedules[0], { step: 3, nonce: 1 });
  assert.match(window.document.body.textContent!, /Trip Plan Locked Successfully!/);
  assert.match(window.document.body.textContent!, /Fast Local · 1/);
  assert.equal(handled, 1);
  await renderPanel(sampleSchedules[0], null);

  // User navigates back to Step 1 via Edit Trip Parameters
  const editButton = [...window.document.querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === 'Edit Trip Parameters',
  )!;
  await act(async () => { editButton.click(); });
  assert.match(window.document.body.textContent!, /Next: Choose Your Ride/);

  // Second selection (nonce 2, not reused nonce 1) opens Step 3 with the new trip
  await renderPanel(sampleSchedules[1], { step: 3, nonce: 2 });
  assert.match(window.document.body.textContent!, /Trip Plan Locked Successfully!/);
  assert.match(window.document.body.textContent!, /Slow Local · 2/);
  assert.equal(handled, 2);

  await act(async () => root.unmount());
});

test('getScheduleMetadataTags resolves explicit tags, infers AC Local from trainType, and deduplicates', () => {
  assert.deepEqual(
    getScheduleMetadataTags({ mode: 'Train', trainType: 'Fast', metadataTags: ['15-Car', '15-Car'] }),
    ['15-Car'],
  );
  assert.deepEqual(
    getScheduleMetadataTags({ mode: 'Train', trainType: 'AC Local', metadataTags: ['12-Car'] }),
    ['12-Car', 'AC Local'],
  );
  assert.deepEqual(
    getScheduleMetadataTags({ mode: 'Train', trainType: 'AC Local', metadataTags: ['AC Local', 'Ladies Special'] }),
    ['AC Local', 'Ladies Special'],
  );
  assert.deepEqual(
    getScheduleMetadataTags({ mode: 'BEST', trainType: undefined, metadataTags: undefined }),
    [],
  );
});

test('filterSchedules filters by AC Local, Ladies Special, and car-length tags and matches tags in search', () => {
  const taggedSchedules: ScheduleRow[] = [
    { ...sampleSchedules[0], metadataTags: ['15-Car'] },
    { ...sampleSchedules[1], metadataTags: ['12-Car', 'Ladies Special'] },
    {
      ...sampleSchedules[2],
      id: 't-ac',
      lineOrRoute: 'AC Fast Local · 3',
      trainType: 'AC Local',
      metadataTags: ['12-Car'],
    },
    sampleSchedules[3],
  ];

  assert.deepEqual(
    filterSchedules(taggedSchedules, { ...defaults, tagFilter: 'AC Local' }, 'Bhandup', 'CSMT').map((r) => r.id),
    ['t-ac'],
  );
  assert.deepEqual(
    filterSchedules(taggedSchedules, { ...defaults, tagFilter: 'Ladies Special' }, 'Bhandup', 'CSMT').map((r) => r.id),
    ['t-slow'],
  );
  assert.deepEqual(
    filterSchedules(taggedSchedules, { ...defaults, tagFilter: '12-Car' }, 'Bhandup', 'CSMT').map((r) => r.id),
    ['t-slow', 't-ac'],
  );
  assert.deepEqual(
    filterSchedules(taggedSchedules, { ...defaults, searchQuery: 'ladies special' }, 'Bhandup', 'CSMT').map((r) => r.id),
    ['t-slow'],
  );
});

test('SchedulesView filtering by AC Local and Ladies Special updates row count accurately', async () => {
  const taggedSchedules: ScheduleRow[] = [
    { ...sampleSchedules[0], metadataTags: ['15-Car'] },
    { ...sampleSchedules[1], metadataTags: ['12-Car', 'Ladies Special'] },
    {
      ...sampleSchedules[2],
      id: 't-ac',
      lineOrRoute: 'AC Fast Local · 3',
      trainType: 'AC Local',
      metadataTags: ['12-Car'],
    },
    sampleSchedules[3],
  ];

  const { document, unmount } = await mount(SchedulesView, {
    schedules: taggedSchedules,
    origin: 'Bhandup',
    destination: 'CSMT',
    travelTime: '08:45 AM',
  });

  const getButton = (text: string) =>
    [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);

  assert.match(document.body.textContent!, /4 results/);

  await act(async () => { getButton('AC Local')?.click(); });
  assert.match(document.body.textContent!, /1 result/);
  assert.match(document.body.textContent!, /AC Fast Local · 3/);
  assert.doesNotMatch(document.body.textContent!, /Slow Local · 2/);

  await act(async () => { getButton('Ladies Special')?.click(); });
  assert.match(document.body.textContent!, /1 result/);
  assert.match(document.body.textContent!, /Slow Local · 2/);
  assert.doesNotMatch(document.body.textContent!, /AC Fast Local · 3/);

  await act(async () => { getButton('Clear Filters')?.click(); });
  assert.match(document.body.textContent!, /4 results/);

  await unmount();
});

test('TripPlannerPanel Step 2 route cards render metadata badges when present', async () => {
  const taggedSchedules: ScheduleRow[] = [
    { ...sampleSchedules[0], metadataTags: ['15-Car'] },
    { ...sampleSchedules[1], metadataTags: ['12-Car', 'Ladies Special'] },
    { ...sampleSchedules[2], trainType: 'AC Local' },
  ];

  const { document, unmount } = await mount(TripPlannerPanel, {
    origin: 'Bhandup',
    setOrigin: () => {},
    destination: 'CSMT',
    setDestination: () => {},
    onSwapStations: () => {},
    travelTime: '08:45 AM',
    setTravelTime: () => {},
    bufferMinutes: 30,
    setBufferMinutes: () => {},
    modeFilter: 'All',
    setModeFilter: () => {},
    schedules: taggedSchedules,
    selectedTrip: null,
    onSelectTrip: () => {},
    onLockPlan: () => {},
  });

  const nextButton = [...document.querySelectorAll('button')].find((b) =>
    b.textContent?.includes('Next: Choose Your Ride'),
  );
  await act(async () => { nextButton?.click(); });

  const text = document.body.textContent!;
  assert.match(text, /15-Car/);
  assert.match(text, /12-Car/);
  assert.match(text, /Ladies Special/);
  assert.match(text, /AC Local/);

  await unmount();
});

test('TripPlannerPanel Step 2 route cards render fast vs slow intermediate stop counts', async () => {
  const { document, unmount } = await mount(TripPlannerPanel, {
    origin: 'Bhandup',
    setOrigin: () => {},
    destination: 'CSMT',
    setDestination: () => {},
    onSwapStations: () => {},
    travelTime: '08:45 AM',
    setTravelTime: () => {},
    bufferMinutes: 30,
    setBufferMinutes: () => {},
    modeFilter: 'Train',
    setModeFilter: () => {},
    schedules: [
      { ...sampleSchedules[0], trainType: 'Fast' },
      { ...sampleSchedules[1], trainType: 'Slow' },
    ],
    selectedTrip: null,
    onSelectTrip: () => {},
    onLockPlan: () => {},
  });

  const nextButton = [...document.querySelectorAll('button')].find((b) =>
    b.textContent?.includes('Next: Choose Your Ride'),
  );
  await act(async () => { nextButton?.click(); });

  const text = document.body.textContent!;
  assert.match(text, /Intermediate stops:/);
  assert.match(text, /5 stops/);
  assert.match(text, /14 stops/);

  await unmount();
});
