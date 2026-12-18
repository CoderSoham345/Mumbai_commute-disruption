import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCommuteClient, analyzeCommuteLocal, calculateFeederBuffer, createDepartureReminderIcs, formatWhatsAppSummary, minutesSinceMidnight, parseClock, assessBestFeeders, timeWindowOverlaps } from '../src/services/commuteAnalyzer';
import { BEST_BUS_ROUTES } from '../src/data/mumbaiTransitData';

const base = { origin: 'Bhandup', destination: 'CSMT', departure_time: '12:30 PM', buffer_minutes: 30, mode: 'All' as const };

test('requires strict HH:MM AM/PM clock values', () => {
  assert.equal(parseClock('08:45 AM'), 525);
  assert.equal(parseClock('8:45 AM'), null);
  assert.equal(parseClock('13:00 PM'), null);
  assert.equal(parseClock('08:61 AM'), null);
});

test('filters advisories outside the departure window', () => {
  const result = analyzeCommuteLocal({ ...base, departure_time: '08:45 AM', advisories_text: '[Central Line] Signal delay from 11:00 AM to 12:00 PM.' });
  assert.equal(result.matchedAlerts.length, 0);
  assert.equal(result.filteredAlerts[0]?.ignoreReason, 'Outside Travel Window');
});

test('separates different corridors and beyond-destination segments', () => {
  const result = analyzeCommuteLocal({ ...base, advisories_text: '[Western Line] Block between Bandra and Borivali from 12:00 PM to 01:00 PM.\n---\n[Central Line] Block between Thane and Dombivli from 12:00 PM to 01:00 PM.' });
  assert.ok(result.filteredAlerts.some(a => a.ignoreReason === 'Different Corridor'));
  assert.ok(result.filteredAlerts.some(a => a.ignoreReason === 'Beyond Destination'));
});

test('returns exactly one best departure window', () => {
  const result = analyzeCommuteLocal({ ...base, advisories_text: '[Central Line] Mega block between Matunga and Mulund from 11:00 AM to 03:00 PM.' });
  assert.equal(result.timeShifts.filter(o => o.isBestWindow).length, 1);
});

test('formats a concise WhatsApp summary with trip and disruption details', () => {
  const summary = formatWhatsAppSummary({
    origin: 'Bhandup', destination: 'CSMT', departureTime: '12:30 PM',
    recommendedWindow: { label: 'Leave 20 mins earlier', departureTime: '12:10 PM' },
    disruptionReason: 'Mega-block between Matunga and Mulund',
  });
  assert.match(summary, /Bhandup → CSMT/);
  assert.match(summary, /Selected departure: 12:30 PM/);
  assert.match(summary, /Recommended window: Leave 20 mins earlier \(12:10 PM\)/);
  assert.match(summary, /Disruption: Mega-block between Matunga and Mulund/);
});

test('creates a valid escaped ICS reminder at the recommended departure time', () => {
  const calendar = createDepartureReminderIcs({
    origin: 'Bhandup, West', destination: 'CSMT', departureTime: '12:30 PM',
    recommendedWindow: { label: 'BEST WINDOW', departureTime: '08:45 AM' },
    // 2026-12-03 00:00 IST, expressed in UTC so the test is device-timezone independent.
    disruptionReason: 'Block; signal delay', eventDate: new Date('2026-12-02T18:30:00Z'),
  });
  assert.match(calendar, /^BEGIN:VCALENDAR\r\nVERSION:2\.0/);
  assert.match(calendar, /BEGIN:VTIMEZONE\r\nTZID:Asia\/Kolkata/);
  assert.match(calendar, /TZOFFSETTO:\+0530/);
  assert.match(calendar, /DTSTART;TZID=Asia\/Kolkata:20261203T084500/);
  assert.match(calendar, /DTEND;TZID=Asia\/Kolkata:20261203T090000/);
  assert.match(calendar, /SUMMARY:Depart: Bhandup\\, West to CSMT/);
  assert.match(calendar, /Disruption: Block\\; signal delay/);
  assert.match(calendar, /BEGIN:VALARM\r\nTRIGGER:-PT15M/);
  assert.match(calendar, /END:VEVENT\r\nEND:VCALENDAR\r\n$/);
  for (const line of calendar.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75, `ICS content line exceeds 75 octets: ${line}`);
});

test('calculateFeederBuffer applies Mumbai rush-hour congestion buffers for BEST feeders', () => {
  assert.equal(calculateFeederBuffer('398 Ltd', 9 * 60), 12);
  assert.equal(calculateFeederBuffer('A-422', 18 * 60 + 30), 18);
  assert.equal(calculateFeederBuffer('398 Ltd', 13 * 60), 0);

  const peakResult = analyzeCommuteLocal({ ...base, departure_time: '09:00 AM', advisories_text: '' });
  const bestReroute = peakResult.reroutes.find(r => r.type === 'BEST');
  assert.ok(bestReroute);
  assert.ok((bestReroute.peakBufferMins ?? 0) >= 10 && (bestReroute.peakBufferMins ?? 0) <= 18);
  assert.equal(bestReroute.travelTimeMins, 55 + (bestReroute.peakBufferMins ?? 0));
});

test('rejects identical origin and destination with a descriptive validation error', () => {
  assert.throws(
    () => analyzeCommuteLocal({ ...base, origin: 'Bhandup', destination: ' bhandup ' }),
    /origin and destination must be different/i,
  );
});

test('falls back to local analyzer on 503 or network failure from /api/analyze', async t => {
  const origFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = origFetch; });

  for (const stub of [
    async () => new Response('Service Unavailable', { status: 503 }),
    async () => { throw new Error('ECONNREFUSED'); },
  ]) {
    globalThis.fetch = stub as typeof fetch;
    const result = await analyzeCommuteClient({
      origin: 'Bhandup',
      destination: 'CSMT',
      travelTime: '12:30 PM',
      bufferMinutes: 30,
      modeFilter: 'All',
      advisoriesText: '[Central Line] Mega block between Matunga and Mulund from 11:00 AM to 03:00 PM.',
      tone: 'casual',
      useBackend: true,
      backendBaseUrl: 'http://127.0.0.1:9999',
    });
    assert.equal(result.engineMode, 'fallback');
    assert.equal(result.verdict, 'REROUTE NEEDED');
    assert.equal(result.timeShifts.filter(o => o.isBestWindow).length, 1);
  }
});

test('matches segment bounds accurately for reverse-order station inputs', () => {
  const advisory = '[Central Line] Block between Matunga and Mulund from 12:00 PM to 01:00 PM.';
  const forward = analyzeCommuteLocal({ ...base, origin: 'Bhandup', destination: 'CSMT', advisories_text: advisory });
  const reverse = analyzeCommuteLocal({ ...base, origin: 'CSMT', destination: 'Bhandup', advisories_text: advisory });
  assert.equal(forward.matchedAlerts.length, 1);
  assert.equal(reverse.matchedAlerts.length, 1);
});

test('filters BEST feeder routes accurately in BEST mode', () => {
  const result = analyzeCommuteLocal({
    origin: 'Bhandup Station (W)',
    destination: 'Powai IIT Main Gate',
    departure_time: '09:00 AM',
    mode: 'BEST',
    advisories_text: '[BEST Bus] Route 398 diversion between Bhandup Station (W) and Powai IIT Main Gate from 08:30 AM to 10:00 AM.\n---\n[Central Line] Signal delay between Thane and Kalyan from 08:30 AM to 10:00 AM.',
  });
  assert.equal(result.matchedAlerts.length, 1);
  assert.equal(result.matchedAlerts[0]?.corridor, 'BEST');
  assert.ok(result.schedules.every(s => s.mode === 'BEST'));
});

test('every BEST feeder route has a service type and status, with details where required', () => {
  for (const route of BEST_BUS_ROUTES) {
    assert.ok(['AC', 'NON-AC', 'LIMITED'].includes(route.serviceType), route.routeNo);
    assert.ok(['ACTIVE', 'CURTAILED', 'DIVERTED'].includes(route.status), route.routeNo);
    if (route.status === 'CURTAILED') assert.ok(route.servedStops && route.servedStops.length < route.stops.length, route.routeNo);
    if (route.status === 'DIVERTED') assert.ok(route.diversion?.via, route.routeNo);
  }
  assert.equal(BEST_BUS_ROUTES.find(r => r.routeNo === 'A-422')?.serviceType, 'AC');
});

test('recommender never picks a curtailed feeder that no longer reaches the destination', () => {
  const feeders = assessBestFeeders('Bhandup', 'Sion Circle');
  const curtailed = feeders.find(f => f.routeNo === '496 Ltd')!;
  assert.equal(curtailed.status, 'CURTAILED');
  assert.equal(curtailed.servesTrip, false);
  assert.ok(feeders.every(f => !f.recommended));
  const result = analyzeCommuteLocal({ origin: 'Bhandup', destination: 'Sion Circle', departure_time: '09:00 AM', mode: 'BEST' });
  const row = result.schedules.find(s => s.lineOrRoute.startsWith('496 Ltd'))!;
  assert.equal(row.status, 'Cancelled');
  assert.match(row.statusNote, /no longer reaches Sion Circle/);
  assert.equal(result.reroutes.find(r => r.type === 'BEST')?.disruptionExposure, 'High');
});

test('curtailed feeder still serving the trip is allowed but flagged', () => {
  const feeders = assessBestFeeders('Bhandup', 'Kurla');
  const curtailed = feeders.find(f => f.routeNo === '496 Ltd')!;
  assert.equal(curtailed.servesTrip, true);
  assert.equal(curtailed.recommended, true);
  assert.match(curtailed.note, /Curtailed: now runs only to Kurla/);
  assert.deepEqual(curtailed.servedStops, ['Bhandup', 'Ghatkopar', 'Kurla']);
});

test('active feeders rank ahead of diverted ones and diversions are flagged', () => {
  const feeders = assessBestFeeders('Kurla Depot', 'Bandra Station (W) Depot');
  assert.equal(feeders[0].routeNo, '311');
  assert.equal(feeders[0].recommended, true);
  const diverted = feeders.find(f => f.routeNo === '321')!;
  assert.equal(diverted.status, 'DIVERTED');
  assert.equal(diverted.recommended, false);
  assert.match(diverted.note, /Diverted via Kalanagar Junction \(Metro construction detour\)/);
});

test('diverted-only feeder is recommended with a diversion warning and Diverted schedule status', () => {
  const result = analyzeCommuteLocal({ origin: 'Bhandup Station (W)', destination: 'Powai IIT Main Gate', departure_time: '09:00 AM', mode: 'BEST' });
  const bestOption = result.reroutes.find(r => r.type === 'BEST')!;
  assert.equal(bestOption.feederRouteNo, '398 Ltd');
  assert.equal(bestOption.feederServiceType, 'LIMITED');
  assert.equal(bestOption.feederStatus, 'DIVERTED');
  assert.equal(bestOption.disruptionExposure, 'Medium');
  assert.match(bestOption.tradeOff, /diverted/i);
  const row = result.schedules.find(s => s.lineOrRoute.startsWith('398 Ltd'))!;
  assert.equal(row.status, 'Diverted');
  assert.equal(row.serviceType, 'LIMITED');
  assert.equal(row.routeStatus, 'DIVERTED');
  assert.equal(result.feederRoutes?.length, BEST_BUS_ROUTES.length);
});

test('matches advisories whose window spans midnight, on both sides of 12 AM', () => {
  const advisory = '[Central Line] Night block between Matunga and Mulund from 11:30 PM to 01:30 AM.';
  for (const departure_time of ['11:45 PM', '11:50 PM', '12:15 AM', '01:00 AM']) {
    const result = analyzeCommuteLocal({ ...base, departure_time, advisories_text: advisory });
    assert.equal(result.matchedAlerts.length, 1, `${departure_time} should match the overnight block`);
  }
  const outside = analyzeCommuteLocal({ ...base, departure_time: '02:30 AM', advisories_text: advisory });
  assert.equal(outside.matchedAlerts.length, 0);
  assert.equal(outside.filteredAlerts[0]?.ignoreReason, 'Outside Travel Window');
  // A normal same-day window still behaves as before.
  const daytime = analyzeCommuteLocal({ ...base, departure_time: '12:30 PM', advisories_text: '[Central Line] Block between Matunga and Mulund from 11:00 AM to 03:00 PM.' });
  assert.equal(daytime.matchedAlerts.length, 1);
});

test('minutesSinceMidnight and timeWindowOverlaps wrap around midnight', () => {
  assert.equal(minutesSinceMidnight(0), 0);
  assert.equal(minutesSinceMidnight(1440), 0);
  assert.equal(minutesSinceMidnight(1530), 90);
  assert.equal(minutesSinceMidnight(-15), 1425);
  const start = parseClock('11:30 PM')!, end = parseClock('01:30 AM')!;
  assert.equal(timeWindowOverlaps(parseClock('11:50 PM')!, 30, start, end), true);
  assert.equal(timeWindowOverlaps(parseClock('12:15 AM')!, 30, start, end), true);
  assert.equal(timeWindowOverlaps(parseClock('02:30 AM')!, 30, start, end), false);
  assert.equal(timeWindowOverlaps(parseClock('08:45 AM')!, 30, parseClock('11:00 AM')!, parseClock('12:00 PM')!), false);
});

test('ICS reminder pins Asia/Kolkata and rolls to the next IST day once the time has passed', () => {
  const calendar = createDepartureReminderIcs({
    origin: 'Bhandup', destination: 'CSMT', departureTime: '11:45 PM',
    recommendedWindow: { label: 'BEST WINDOW', departureTime: '11:45 PM' },
    // 2026-12-18 23:50 IST: tonight's 11:45 PM IST departure is already gone.
    eventDate: new Date('2026-12-18T18:20:00Z'),
  });
  assert.match(calendar, /DTSTART;TZID=Asia\/Kolkata:20261219T234500/);
  assert.match(calendar, /DTEND;TZID=Asia\/Kolkata:20261220T000000/);
  // The event itself must not use floating local time (VTIMEZONE's DTSTART may).
  assert.doesNotMatch(calendar, /DTSTAMP:[^\r]+\r\nDTSTART:\d/);
});
