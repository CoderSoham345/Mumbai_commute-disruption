import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCommuteClient, analyzeCommuteLocal, calculateFeederBuffer, createDepartureReminderIcs, formatWhatsAppSummary, inferTripDirection, parseClock, normalizeTimeInput, assessBestFeeders } from '../src/services/commuteAnalyzer';
import { BEST_BUS_ROUTES } from '../src/data/mumbaiTransitData';
import { getStepFreeAccessGuidance } from '../src/data/stepFreeAccess';

const base = { origin: 'Bhandup', destination: 'CSMT', departure_time: '12:30 PM', buffer_minutes: 30, mode: 'All' as const };

test('accepts valid 12-hour and 24-hour clock values', () => {
  assert.equal(parseClock('08:45 AM'), 525);
  assert.equal(parseClock('8:45 AM'), 525);
  assert.equal(parseClock('13:00 PM'), null);
  assert.equal(parseClock('08:61 AM'), null);
});

test('normalizes mixed clock formats to minutes from midnight', () => {
  for (const [raw, expected] of [
    ['12:00 AM', 0],
    ['12:00 PM', 720],
    ['09:30 PM', 1290],
    ['21:30', 1290],
    ['9:30 pm', 1290],
  ] as const) {
    assert.equal(parseClock(raw), expected, raw);
  }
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
    disruptionReason: 'Block; signal delay', eventDate: new Date('2026-12-02T18:30:00Z'),
  });
  assert.match(calendar, /^BEGIN:VCALENDAR\r\nVERSION:2\.0/);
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

test('shows Dadar, Kurla and CSMT station access advisories on the Bhandup-CSMT route', () => {
  const result = analyzeCommuteLocal({
    ...base,
    departure_time: '09:00 AM',
    advisories_text: '',
  });

  const stations = result.stationAccessAdvisories?.map(advisory => advisory.station);
  assert.deepEqual(stations, ['Dadar', 'Kurla', 'CSMT']);
  assert.equal(result.matchedCount, result.matchedAlerts.length);
});

test('shows Dadar and Andheri access advisories on the Western Line route', () => {
  const result = analyzeCommuteLocal({
    ...base,
    origin: 'Dadar',
    destination: 'Andheri',
    departure_time: '09:00 AM',
    advisories_text: '',
  });

  const stations = result.stationAccessAdvisories?.map(advisory => advisory.station);
  assert.deepEqual(stations, ['Dadar', 'Andheri']);
});

test('does not show station access advisories outside their active time window', () => {
  const result = analyzeCommuteLocal({
    ...base,
    departure_time: '01:00 PM',
    advisories_text: '',
  });

  assert.deepEqual(result.stationAccessAdvisories, []);
});

test('does not show railway station access advisories on an unrelated BEST-only route', () => {
  const result = analyzeCommuteLocal({
    origin: 'Bhandup Station (W)',
    destination: 'Powai IIT Main Gate',
    departure_time: '09:00 AM',
    mode: 'BEST',
    advisories_text: '',
  });

  assert.deepEqual(result.stationAccessAdvisories, []);
});

test('includes step-free access for origin, destination, and matched transfer stations', () => {
  const guidance = getStepFreeAccessGuidance('Borivali', 'CSMT');
  const stations = guidance.map((item) => item.station);
  const roles = Object.fromEntries(guidance.map((item) => [item.station, item.role]));

  assert.ok(stations.includes('Borivali'));
  assert.ok(stations.includes('CSMT'));
  assert.ok(stations.includes('Dadar'));
  assert.equal(roles['Dadar'], 'Transfer');
  assert.equal(guidance.find((item) => item.station === 'CSMT')?.status, 'accessible');
});

test('missing station step-free access is Unknown rather than accessible', () => {
  const guidance = getStepFreeAccessGuidance('Imaginary Origin', 'Imaginary Destination');

  assert.deepEqual(guidance.map((item) => item.status), ['unknown', 'unknown']);
  assert.ok(guidance.every((item) => item.note.includes('No verified')));
});

test('analyzeCommuteLocal includes step-free access without changing route results', () => {
  const result = analyzeCommuteLocal({
    ...base,
    advisories_text: '',
  });

  assert.ok(result.stepFreeAccess?.some((item) => item.station === 'Bhandup' && item.status === 'unknown'));
  assert.ok(result.stepFreeAccess?.some((item) => item.station === 'CSMT' && item.status === 'accessible'));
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

test('normalizes midnight and rejects malformed clock inputs', () => {
  for (const [raw, expected] of [['00:15', 15], ['23:45', 1425], ['24:00', 0], [' 11:50 pm ', 1430], ['12:00 AM', 0]] as const) {
    assert.equal(normalizeTimeInput(raw), expected);
  }
  for (const raw of ['11:5 pm', '25:00', '', '24:01', '00:15 PM']) {
    assert.equal(normalizeTimeInput(raw), null);
  }
});

test('overnight windows include start, exclude end, and reject zero duration', () => {
  for (const [departure, expected] of [['23:49', 0], ['23:50', 1], ['00:00', 1], ['00:14', 1], ['00:15', 0]] as const) {
    const result = analyzeCommuteLocal({ ...base, departure_time: departure, buffer_minutes: 0, advisories_text: '[Central Line] Block from 11:50 PM to 00:15.' });
    assert.equal(result.matchedCount, expected, departure);
  }
  for (const advisory of ['Block from 24:00 to 00:00.', 'Block from 11:5 pm to 00:15.']) {
    assert.equal(analyzeCommuteLocal({ ...base, departure_time: '00:00', buffer_minutes: 0, advisories_text: advisory }).matchedCount, 0);
  }
  assert.equal(analyzeCommuteLocal({ ...base, departure_time: '00:05', buffer_minutes: 20, advisories_text: 'Block from 23:40 to 23:55.' }).matchedCount, 1);
});

test('IST calendar reminder rolls DTEND into the next calendar day', () => {
  const calendar = createDepartureReminderIcs({
    origin: 'Bhandup', destination: 'CSMT', departureTime: '23:50',
    recommendedWindow: { label: 'Selected', departureTime: '23:50' },
    eventDate: new Date('2026-12-03T12:00:00Z'),
  });
  assert.match(calendar, /BEGIN:VTIMEZONE\r\nTZID:Asia\/Kolkata/);
  assert.match(calendar, /DTSTART;TZID=Asia\/Kolkata:20261203T235000/);
  assert.match(calendar, /DTEND;TZID=Asia\/Kolkata:20261204T000500/);
});

test('filters reverse-direction blocks and supports Fast/Slow track filtering', () => {
  assert.equal(inferTripDirection('Bhandup', 'CSMT', 'Central'), 'UP');
  assert.equal(inferTripDirection('CSMT', 'Kalyan', 'Central'), 'DOWN');

  const upFastBlock = '[Central Line] UP Fast mega block between Matunga and Mulund from 12:00 PM to 01:00 PM.';
  // DOWN traveler (CSMT -> Kalyan) must ignore UP-only block
  const downTrip = analyzeCommuteLocal({ ...base, origin: 'CSMT', destination: 'Kalyan', advisories_text: upFastBlock });
  assert.equal(downTrip.matchedAlerts.length, 0);
  assert.equal(downTrip.filteredAlerts[0]?.ignoreReason, 'Reverse Direction');

  // UP Fast traveler (Bhandup -> CSMT) matches UP Fast block and gets Fast-to-Slow diversion guidance
  const upFastTrip = analyzeCommuteLocal({ ...base, trackPreference: 'FAST', advisories_text: upFastBlock });
  assert.equal(upFastTrip.matchedAlerts.length, 1);
  assert.match(upFastTrip.alternativeAction, /Slow/i);

  // UP Slow traveler filters out Fast-only block
  const upSlowTrip = analyzeCommuteLocal({ ...base, trackPreference: 'SLOW', advisories_text: upFastBlock });
  assert.equal(upSlowTrip.matchedAlerts.length, 0);
  assert.equal(upSlowTrip.filteredAlerts[0]?.ignoreReason, 'Other Track');
});

test('matches a wide overnight block on both sides of midnight', () => {
  const advisory = '[Central Line] Night block between Matunga and Mulund from 11:30 PM to 01:30 AM.';
  for (const departure_time of ['11:45 PM', '11:50 PM', '12:15 AM', '01:00 AM']) {
    const result = analyzeCommuteLocal({ ...base, departure_time, advisories_text: advisory });
    assert.equal(result.matchedAlerts.length, 1, `${departure_time} should match the overnight block`);
  }
  const outside = analyzeCommuteLocal({ ...base, departure_time: '02:30 AM', advisories_text: advisory });
  assert.equal(outside.matchedAlerts.length, 0);
  assert.equal(outside.filteredAlerts[0]?.ignoreReason, 'Outside Travel Window');
});

test('ICS reminder rolls to the next IST day once the departure time has passed', () => {
  const calendar = createDepartureReminderIcs({
    origin: 'Bhandup', destination: 'CSMT', departureTime: '11:45 PM',
    recommendedWindow: { label: 'BEST WINDOW', departureTime: '11:45 PM' },
    // 2026-12-18 23:50 IST: tonight's 11:45 PM IST departure is already gone.
    eventDate: new Date('2026-12-18T18:20:00Z'),
  });
  assert.match(calendar, /DTSTART;TZID=Asia\/Kolkata:20261219T234500/);
  assert.match(calendar, /DTEND;TZID=Asia\/Kolkata:20261220T000000/);
  assert.doesNotMatch(calendar, /DTSTAMP:[^\r]+\r\nDTSTART:\d/);
});

test('recognizes Marathi and Hindi disruption keywords', () => {
  for (const [keyword, severity] of [
    ['मेगा ब्लॉक', 'Block'], ['मेगाब्लॉक', 'Block'], ['रद्द', 'Cancellation'], ['निरस्त', 'Cancellation'],
    ['वळवण्यात', 'Diversion'], ['डायवर्ट', 'Diversion'], ['गाड्या उशिराने', 'Delay'], ['देरी से', 'Delay'],
    ['विलंब', 'Delay'], ['जलभराव', 'Delay'], ['जलजमाव', 'Delay'], ['पाणी साचल्यामुळे', 'Delay'], ['पानी भरा', 'Delay'],
  ] as const) {
    const result = analyzeCommuteLocal({ ...base, advisories_text: `${keyword}` });
    assert.equal(result.matchedAlerts[0]?.severity, severity, keyword);
    assert.equal(result.estimatedDelay, '+25m', keyword);
  }
});

test('reads stations and times from full Marathi and Hindi mega-block notices', () => {
  for (const text of [
    'मध्य रेल्वेवर माटुंगा ते मुलुंड दरम्यान सकाळी ११.०० ते दुपारी ३.०० पर्यंत मेगा ब्लॉक',
    'मध्य रेलवे पर माटुंगा से मुलुंड के बीच सुबह 11:00 बजे से दोपहर 3:00 बजे तक मेगा ब्लॉक',
  ]) {
    const inside = analyzeCommuteLocal({ ...base, advisories_text: text });
    assert.equal(inside.matchedAlerts[0]?.severity, 'Block', text);
    assert.deepEqual(inside.matchedAlerts[0]?.affectedSegment, { from: 'Matunga', to: 'Mulund' });
    const outside = analyzeCommuteLocal({ ...base, departure_time: '08:00 PM', advisories_text: text });
    assert.equal(outside.filteredAlerts[0]?.ignoreReason, 'Outside Travel Window', text);
  }
});

test('puts Marathi Western and Harbour notices on the right corridor', () => {
  for (const text of ['पश्चिम रेल्वेवर मेगा ब्लॉक', 'हार्बर मार्गावर मेगा ब्लॉक']) {
    const result = analyzeCommuteLocal({ ...base, advisories_text: text });
    assert.equal(result.filteredAlerts[0]?.ignoreReason, 'Different Corridor', text);
  }
});