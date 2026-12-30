import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RouteComparison } from '../src/components/RouteComparison';
import {
  countTransfers,
  describeDifferences,
  disruptionExposure,
  routesToList,
  summarizeRoute,
  togglePinned,
} from '../src/utils/routeComparison';
import type { ScheduleRow } from '../src/types/commute';

const train: ScheduleRow = {
  id: 't1',
  mode: 'Train',
  lineOrRoute: 'Fast Local',
  trainType: 'Fast',
  scheduledDeparture: '09:00 AM',
  adjustedDeparture: '09:00 AM',
  durationMins: 45,
  adjustedDurationMins: 45,
  status: 'Available',
  statusNote: 'Scheduled service',
  platformOrFrequency: 'Platform 1',
};
const bus: ScheduleRow = {
  ...train,
  id: 'b1',
  mode: 'BEST',
  lineOrRoute: 'Bus 7',
  trainType: undefined,
  durationMins: 54,
  adjustedDurationMins: 54,
  status: 'Diverted',
};

test('trains on one corridor and buses need no transfer', () => {
  assert.equal(countTransfers('Train', 'Bhandup', 'CSMT'), 0);
  assert.equal(countTransfers('BEST', 'Bhandup', 'Churchgate'), 0);
});

test('a train between Central and Western needs one transfer', () => {
  assert.equal(countTransfers('Train', 'Bhandup', 'Churchgate'), 1);
});

test('transfers are unknown for a station on no rail corridor', () => {
  assert.equal(countTransfers('Train', 'Nowhere', 'CSMT'), null);
});

test('exposure follows status and added minutes', () => {
  assert.equal(disruptionExposure(train), 'None');
  assert.equal(disruptionExposure({ ...train, adjustedDurationMins: 70 }), 'Medium');
  assert.equal(disruptionExposure(bus), 'Medium');
  assert.equal(disruptionExposure({ ...train, status: 'Cancelled' }), 'High');
});

test('differences name the better route on each measure', () => {
  const a = summarizeRoute(train, 'Bhandup', 'CSMT');
  const b = summarizeRoute(bus, 'Bhandup', 'CSMT');
  assert.deepEqual(describeDifferences(a, b), [
    'Fast Local is 9 min faster than Bus 7.',
    'Neither needs a transfer.',
    'Crowd level cannot be compared (no estimate for buses).',
    'Fast Local is less exposed to disruption.',
  ]);
});

test('a cancelled route is named before any time comparison', () => {
  const a = summarizeRoute(train, 'Bhandup', 'CSMT');
  const b = summarizeRoute({ ...train, id: 't2', lineOrRoute: 'Slow Local', status: 'Cancelled' }, 'Bhandup', 'CSMT');
  assert.equal(describeDifferences(a, b)[0], 'Slow Local is cancelled.');
});

test('comparing lists running buses below the three trains', () => {
  const rows = [
    ...['t1', 't2', 't3', 't4'].map((id) => ({ ...train, id })),
    { ...bus, id: 'gone', status: 'Cancelled' as const },
    ...['b1', 'b2', 'b3', 'b4'].map((id) => ({ ...bus, id })),
  ];
  const ids = (comparing: boolean, selected?: string) => routesToList(rows, comparing, selected).map((r) => r.id);

  assert.deepEqual(ids(false), ['t1', 't2', 't3']);
  assert.deepEqual(ids(true), ['t1', 't2', 't3', 'b1', 'b2', 'b3']);
  assert.deepEqual(ids(false, 'b2'), ['t1', 't2', 't3', 'b2']);
  assert.deepEqual(ids(true, 'b2'), ['t1', 't2', 't3', 'b1', 'b2', 'b3']);
});

test('at most two routes can be pinned, and a pin can be removed', () => {
  assert.deepEqual(togglePinned(['a'], 'b'), ['a', 'b']);
  assert.deepEqual(togglePinned(['a', 'b'], 'c'), ['a', 'b']);
  assert.deepEqual(togglePinned(['a', 'b'], 'a'), ['b']);
});

test('the panel asks for a second route, then shows the duration difference', () => {
  const routes = [train, bus].map((row) => summarizeRoute(row, 'Bhandup', 'CSMT'));
  const render = (count: number) =>
    renderToStaticMarkup(React.createElement(RouteComparison, { routes: routes.slice(0, count), onClear: () => {} }));

  assert.match(render(1), /Pin one more route/);
  assert.match(render(2), /9 min faster/);
  assert.match(render(2), /Clear comparison/);
});
