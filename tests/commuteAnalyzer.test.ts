import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCommuteClient, analyzeCommuteLocal, calculateFeederBuffer, createDepartureReminderIcs, formatWhatsAppSummary, parseClock } from '../src/services/commuteAnalyzer';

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
    disruptionReason: 'Block; signal delay', eventDate: new Date(2026, 11, 3, 0, 0, 0),
  });
  assert.match(calendar, /^BEGIN:VCALENDAR\r\nVERSION:2\.0/);
  assert.match(calendar, /DTSTART:20261203T084500/);
  assert.match(calendar, /DTEND:20261203T090000/);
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
