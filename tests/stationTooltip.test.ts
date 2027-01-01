import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act, useState } from 'react';
import { JSDOM } from 'jsdom';
import { TransitMapView } from '../src/components/TransitMapView';
import { SCHEMATIC_NODES } from '../src/data/mumbaiTransitData';
import { nextStationTime, stationMapAlerts } from '../src/utils/stationTooltip';
import type { MapSegmentAlert, ScheduleRow } from '../src/types/commute';

const station = (name: string) => SCHEMATIC_NODES.find(node => node.name === name)!;
const row = (time: string, extra: Partial<ScheduleRow> = {}): ScheduleRow => ({
  id: time, mode: 'Train', lineOrRoute: 'Fast Local', trainType: 'Fast',
  scheduledDeparture: time, adjustedDeparture: time, durationMins: 45, adjustedDurationMins: 45,
  status: 'Available', statusNote: '', platformOrFrequency: 'Platform 1', ...extra,
});

const alerts: MapSegmentAlert[] = [
  { from: 'Matunga', to: 'Mulund', corridor: 'Central', severity: 'Block' },
  { from: 'Bandra', to: 'Borivali', corridor: 'Western', severity: 'Delay' },
  { from: 'Wadala Road', to: 'Mankhurd', corridor: 'Harbour', severity: 'Maintenance' },
  { from: 'CSMT', to: 'CSMT', corridor: 'General', severity: 'General' },
];

test('station advisories match actual inclusive corridor segments and endpoints', () => {
  assert.deepEqual(stationMapAlerts(station('Bhandup'), alerts), [alerts[0]]);
  assert.deepEqual(stationMapAlerts(station('Kurla'), alerts), [alerts[0], alerts[2]]);
  assert.deepEqual(stationMapAlerts(station('CSMT'), alerts), [alerts[3]]);
  assert.deepEqual(stationMapAlerts(station('Virar'), alerts), []);
  assert.deepEqual(stationMapAlerts(station('Bhandup'), [{ ...alerts[0], from: 'Mulund', to: 'Matunga' }]).length, 1);
});

test('next available origin schedule uses adjusted time and actual crowd heuristic', () => {
  const result = nextStationTime(station('Bhandup'), 'Bhandup', 'CSMT', '08:00', [
    row('08:30'), row('07:59'), row('08:05', { status: 'Cancelled' }),
    row('08:15'), row('08:01', { adjustedDeparture: 'invalid' }),
  ]);
  assert.equal(result?.time, '08:15 AM');
  assert.equal(result?.kind, 'Departure');
  assert.equal(result?.crowd?.level, 'High');
  assert.equal(result?.nextDay, false);
});

test('unrelated stations and invalid or stale estimates are not given invented departures', () => {
  assert.equal(nextStationTime(station('Kurla'), 'Bhandup', 'CSMT', '08:00', [row('08:10')]), null);
  assert.equal(nextStationTime(station('Bhandup'), 'Bhandup', 'CSMT', '08:00', [row('07:55')]), null);
  assert.equal(nextStationTime(station('Bhandup'), 'Bhandup', 'CSMT', 'invalid', [row('08:10')]), null);
  assert.equal(nextStationTime(station('Bhandup'), 'Bhandup', 'CSMT', '08:00', [
    row('08:10', { stopByStop: [{ station: 'Kurla', timeOffsetMins: 0 }] }),
  ]), null);
});

test('per-stop estimates handle midnight, distinguish arrivals, and do not fabricate bus crowd data', () => {
  const service = row('23:45', { mode: 'BEST', lineOrRoute: 'Route 496', stopByStop: [
    { station: 'Bhandup', timeOffsetMins: 0 },
    { station: 'Kurla', timeOffsetMins: 30 },
    { station: 'CSMT', timeOffsetMins: 40 },
  ] });
  const stop = nextStationTime(station('Kurla'), 'Bhandup', 'CSMT', '23:50', [service]);
  assert.equal(stop?.time, '12:15 AM');
  assert.equal(stop?.kind, 'Stop ETA');
  assert.equal(stop?.nextDay, true);
  assert.equal(stop?.crowd, null);
  const arrival = nextStationTime(station('CSMT'), 'Bhandup', 'CSMT', '23:50', [service]);
  assert.equal(arrival?.time, '12:25 AM');
  assert.equal(arrival?.kind, 'Arrival');
  assert.equal(nextStationTime(station('Bhandup'), 'Bhandup', 'CSMT', '23:55', [row('00:05')])?.nextDay, true);
});

test('hover shows scoped data and inspector actions update selected route endpoints', async () => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true });
  const { window } = dom;
  const descriptors = Object.fromEntries(['window', 'document', 'Node', 'IS_REACT_ACT_ENVIRONMENT']
    .map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, { window, document: window.document, Node: window.Node, IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(window.document.getElementById('root')!);
  function Harness() {
    const [origin, setOrigin] = useState('Bhandup');
    const [destination, setDestination] = useState('CSMT');
    return React.createElement(TransitMapView, {
      origin, destination, setOrigin, setDestination,
      mapAlerts: alerts, timeShifts: [], schedules: [row('08:15')], referenceTime: '08:00',
    });
  }
  const stationMarker = (name: string) => Array.from(window.document.querySelectorAll('g.cursor-pointer'))
    .find(node => node.querySelector('text')?.textContent === name)!;
  const button = (name: string) => Array.from(window.document.querySelectorAll('button'))
    .find(node => node.textContent?.trim() === name)!;
  const routeEndpoint = (axis: string) => window.document.querySelector('line[stroke="#67e8f9"]')?.getAttribute(axis);
  const emit = async (node: Element, type: string) => act(async () => {
    node.dispatchEvent(new window.MouseEvent(type, { bubbles: true }));
  });
  try {
    await act(async () => root.render(React.createElement(Harness)));
    await emit(stationMarker('Bhandup'), 'mouseover');
    const tooltip = window.document.querySelector('[role="tooltip"]')!;
    assert.match(tooltip.textContent!, /08:15 AM IST/);
    assert.match(tooltip.textContent!, /High Crowd/);
    assert.match(tooltip.textContent!, /Central: Block/);
    assert.doesNotMatch(tooltip.textContent!, /Western: Delay/);
    await emit(stationMarker('Bhandup'), 'mouseout');
    assert.equal(window.document.querySelector('[role="tooltip"]'), null);

    await emit(stationMarker('Virar'), 'mouseover');
    assert.match(window.document.querySelector('[role="tooltip"]')!.textContent!, /Unavailable for this trip/);
    await emit(stationMarker('Virar'), 'mouseout');
    const marker = stationMarker('Kurla');
    const viewport = marker.closest('svg')!.parentElement!;
    const captures: string[] = [];
    let heldPointer: number | undefined;
    Object.assign(marker, {
      setPointerCapture: (id: number) => captures.push(`unexpected-marker-capture-${id}`),
    });
    Object.assign(viewport, {
      setPointerCapture: (id: number) => { heldPointer = id; captures.push(`viewport-capture-${id}`); },
      hasPointerCapture: (id: number) => heldPointer === id,
      releasePointerCapture: (id: number) => { heldPointer = undefined; captures.push(`viewport-release-${id}`); },
    });
    const pointer = (type: string, clientX = 0, clientY = 0) => Object.assign(
      new window.MouseEvent(type, { bubbles: true, button: 0, clientX, clientY }),
      { pointerId: 7, pointerType: 'mouse' },
    );
    const press = (node: Element, type: string, x = 0, y = 0) =>
      act(async () => node.dispatchEvent(pointer(type, x, y)));
    // Preserve upstream's deferred capture: an ordinary station click must
    // reach the marker, while a real drag only captures after its threshold.
    await press(marker.querySelector('circle[fill]:not([fill="none"])')!, 'pointerdown');
    await press(marker, 'pointermove', 2, 1);
    await press(marker, 'pointerup', 2, 1);
    assert.deepEqual(captures, []);
    await emit(marker, 'click');
    await emit(button('Set as Origin'), 'click');
    assert.equal(routeEndpoint('x1'), String(station('Kurla').x));
    assert.equal(routeEndpoint('y1'), String(station('Kurla').y));
    const andheri = stationMarker('Andheri');
    await press(andheri, 'pointerdown');
    await press(andheri, 'pointermove', 15, 10);
    await press(viewport, 'pointerup', 15, 10);
    assert.deepEqual(captures, ['viewport-capture-7', 'viewport-release-7']);
    // A synthetic post-drag click must not switch the inspector.
    await emit(andheri, 'click');
    assert.match(window.document.body.textContent!, /Station InspectorKurla/);
    assert.equal(andheri.querySelector('circle[fill]:not([fill="none"])')!.getAttribute('fill'), '#3b82f6');
    await press(andheri, 'pointerdown');
    await press(andheri, 'pointerup');
    await emit(andheri, 'click');
    await emit(button('Set as Destination'), 'click');
    assert.equal(routeEndpoint('x2'), String(station('Andheri').x));
    assert.equal(routeEndpoint('y2'), String(station('Andheri').y));
    // Upstream waterlogging hotspot popover must remain clickable and
    // dismissible, with the very same map container used for tooltip fitting.
    const hotspot = window.document.querySelector('[data-hotspot]')!;
    await press(hotspot, 'pointerdown');
    await press(hotspot, 'pointerup');
    assert.deepEqual(captures, ['viewport-capture-7', 'viewport-release-7']);
    await emit(hotspot, 'click');
    assert.equal(hotspot.getAttribute('aria-pressed'), 'true');
    assert.match(window.document.body.textContent!, /Static hotspot estimate, not a live flood report/);
    await act(async () => window.document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    assert.equal(hotspot.getAttribute('aria-pressed'), 'false');
    await emit(hotspot, 'click');
    assert.equal(hotspot.getAttribute('aria-pressed'), 'true');
    await emit(button('Close'), 'click');
    assert.equal(hotspot.getAttribute('aria-pressed'), 'false');

  } finally {
    await act(async () => root.unmount());
    window.close();
    for (const [key, descriptor] of Object.entries(descriptors)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
