import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import { generateIcsContent, type IcsTripEvent } from '../src/utils/icsExport';
import { splitCrossCorridorTrip } from '../src/engine/multiLegAnalyzer';

const trip: IcsTripEvent = {
  origin: 'Bhandup', destination: 'CSMT', date: '2026-12-29',
  departureTime: '23:45', arrivalTime: '00:25',
};
const timestamps = (ics: string) => {
  const start = /^DTSTART;TZID=Asia\/Kolkata:(\d{8}T\d{6})\r?$/m.exec(ics)?.[1];
  const end = /^DTEND;TZID=Asia\/Kolkata:(\d{8}T\d{6})\r?$/m.exec(ics)?.[1];
  assert.ok(start && end, 'both event times must be Asia/Kolkata wall-clock values');
  assert.ok(end > start, 'calendar trip must have a positive duration');
  return [start, end];
};

for (const [zone, offset] of [['UTC', 0], ['Asia/Kolkata', -330], ['America/New_York', 300]] as const) {
  test(`full trip export is host-timezone independent (${zone})`, () => {
    const previous = process.env.TZ;
    try {
      process.env.TZ = zone;
      assert.equal(new Date('2026-12-29T12:00Z').getTimezoneOffset(), offset);
      const daytime = generateIcsContent({ ...trip, departureTime: '09:00 AM', arrivalTime: '09:45 AM' });
      assert.deepEqual(timestamps(daytime), ['20261229T090000', '20261229T094500']);
      const overnight = generateIcsContent(trip);
      assert.deepEqual(timestamps(overnight), ['20261229T234500', '20261230T002500']);
      assert.match(overnight, /BEGIN:VTIMEZONE\r\nTZID:Asia\/Kolkata/);
      assert.match(overnight, /TZOFFSETFROM:\+0530\r\nTZOFFSETTO:\+0530/);
      assert.match(overnight, /DTSTAMP:\d{8}T\d{6}Z\r\n/);
      assert.deepEqual(timestamps(generateIcsContent({ ...trip, date: '2026-12-31' })), ['20261231T234500', '20270101T002500']);
      assert.deepEqual(timestamps(generateIcsContent({ ...trip, date: '2028-02-29' })), ['20280229T234500', '20280301T002500']);
      // The date defaults to today's date in Mumbai even when UTC is still yesterday.
      const defaultDate = generateIcsContent({ ...trip, date: undefined }, new Date('2026-12-28T20:00:00Z'));
      assert.deepEqual(timestamps(defaultDate), ['20261229T234500', '20261230T002500']);
      assert.match(defaultDate, /DTSTAMP:20261228T200000Z\r\n/);
      assert.deepEqual(timestamps(generateIcsContent({ ...trip, departureTime: '12:00 AM', arrivalTime: '12:00 PM' })), ['20261229T000000', '20261229T120000']);
    } finally {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    }
  });
}

test('adds only explicitly supplied multi-leg transfer buffers to the arrival, including midnight rollover', () => {
  const plan = splitCrossCorridorTrip({ origin: 'Borivali', destination: 'Airoli', fromCorridor: 'Western', toCorridor: 'Trans-Harbour' });
  assert.equal(plan.legs.length, 3);
  assert.equal(plan.totalTransferBufferMins, 18);
  const event = { ...trip, origin: 'Borivali', destination: 'Airoli', departureTime: '23:15', arrivalTime: '23:55' };
  assert.deepEqual(timestamps(generateIcsContent(event)), ['20261229T231500', '20261229T235500']);
  assert.deepEqual(timestamps(generateIcsContent({ ...event, transferBufferMins: plan.totalTransferBufferMins })), ['20261229T231500', '20261230T001300']);
  assert.deepEqual(timestamps(generateIcsContent({ ...trip, transferBufferMins: plan.totalTransferBufferMins })), ['20261229T234500', '20261230T004300']);
  const single = splitCrossCorridorTrip({ origin: 'Bhandup', destination: 'CSMT', fromCorridor: 'Central', toCorridor: 'Central' });
  assert.equal(single.totalTransferBufferMins, 0);
  assert.deepEqual(timestamps(generateIcsContent({ ...trip, transferBufferMins: single.totalTransferBufferMins })), timestamps(generateIcsContent(trip)));
});

test('rejects invalid clocks, invalid dates and invalid transfer buffers rather than emitting misleading trips', () => {
  for (const departureTime of ['25:00', '12:60', '0:30 AM', 'invalid']) {
    assert.throws(() => generateIcsContent({ ...trip, departureTime }), /clock/i);
  }
  assert.throws(() => generateIcsContent({ ...trip, arrivalTime: '23:99' }), /clock/i);
  for (const date of ['2026-02-30', '2026-13-01', 'not-a-date']) {
    assert.throws(() => generateIcsContent({ ...trip, date }), /date/i);
  }
  for (const transferBufferMins of [-1, 0.5, Infinity, NaN]) {
    assert.throws(() => generateIcsContent({ ...trip, transferBufferMins }), /buffer/i);
  }
});

test('clicking export uses the selected time shift arrival and never invents an arrival when the plan is missing', async () => {
  // Keep the pure calendar checks independent of the UI module graph.
  const { analyzeCommuteLocal } = await import('../src/services/commuteAnalyzer');
  const { ShareCalendarExport } = await import('../src/components/SimulatorVerdictPanel');
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true, url: 'https://example.test/' });
  const { window } = dom;
  const previousGlobals = { window: globalThis.window, document: globalThis.document, Node: globalThis.Node, IS_REACT_ACT_ENVIRONMENT: (globalThis as any).IS_REACT_ACT_ENVIRONMENT };
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  let downloaded: Blob | undefined;
  Object.assign(globalThis, { window, document: window.document, Node: window.Node, IS_REACT_ACT_ENVIRONMENT: true });
  URL.createObjectURL = (blob) => {
    assert.ok(blob instanceof Blob);
    downloaded = blob;
    return 'blob:test';
  };
  URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = () => {};
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(window.document.getElementById('root')!);
  try {
    const result = analyzeCommuteLocal({ origin: 'Bhandup', destination: 'CSMT', departure_time: '23:45', buffer_minutes: 30, mode: 'All' });
    const shift = result.timeShifts.find(option => option.offsetMinutes === 0)!;
    assert.equal(shift.departureTime, '11:45 PM');
    assert.equal(shift.arrivalTime, '12:35 AM');
    assert.notEqual(result.timeShifts.find(option => option.isBestWindow)?.departureTime, shift.departureTime);
    const props = { analysisResult: result, origin: 'Bhandup', destination: 'CSMT', selectedTimeShift: shift, departureTime: '23:45' };
    await act(async () => root.render(React.createElement(ShareCalendarExport, props)));
    // Preserve upstream direct-send sharing alongside the corrected calendar export.
    const whatsAppLink = Array.from(window.document.querySelectorAll('a')).find(link => link.textContent?.includes('Send on WhatsApp'));
    assert.ok(whatsAppLink);
    const whatsAppUrl = new URL(whatsAppLink.href);
    assert.equal(whatsAppUrl.origin, 'https://wa.me');
    const shareMessage = whatsAppUrl.searchParams.get('text') ?? '';
    assert.match(shareMessage, /Selected departure: 11:45 PM/);
    const sharedRoute = new URL(shareMessage.split('Open this commute: ')[1]);
    assert.equal(sharedRoute.searchParams.get('origin'), 'Bhandup');
    assert.equal(sharedRoute.searchParams.get('dest'), 'CSMT');
    assert.equal(sharedRoute.searchParams.get('time'), '11:45 PM');
    const exportButton = Array.from(window.document.querySelectorAll('button')).find(button => button.textContent?.includes('Export .ics'))!;
    await act(async () => exportButton.click());
    assert.ok(downloaded, 'the real export button should generate a download');
    const [start, end] = timestamps(await downloaded.text());
    assert.ok(start.endsWith('T234500'));
    assert.ok(end.endsWith('T003500'));
    downloaded = undefined;
    await act(async () => root.render(React.createElement(ShareCalendarExport, { ...props, selectedTimeShift: null })));
    await act(async () => exportButton.click());
    const recommendedIcs = downloaded as Blob | undefined;
    assert.ok(recommendedIcs);
    assert.ok(timestamps(await recommendedIcs.text())[0].endsWith('T232500'));
    downloaded = undefined;
    await act(async () => root.render(React.createElement(ShareCalendarExport, { ...props, selectedTimeShift: { ...shift, arrivalTime: 'invalid' } })));
    await act(async () => exportButton.click());
    assert.match(window.document.querySelector('[role=alert]')?.textContent ?? '', /Unable to export/);
    assert.equal(downloaded, undefined);
    await act(async () => root.render(React.createElement(ShareCalendarExport, { ...props, analysisResult: { ...result, timeShifts: [] }, selectedTimeShift: null })));
    assert.equal(exportButton.disabled, true);
    await act(async () => exportButton.click());
    assert.equal(downloaded, undefined);
  } finally {
    await act(async () => root.unmount());
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
    Object.assign(globalThis, previousGlobals);
    window.close();
  }
});
