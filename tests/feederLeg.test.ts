import test from 'node:test';
import assert from 'node:assert/strict';
import { FEEDER_CONNECTORS, getConnectorById, getConnectorsForStation } from '../src/data/feederConnectors';
import {
  addMinutesToClock,
  buildFeederLeg,
  formatFeederLegLine,
  getDoorToDoorMinutes,
  withFeeder,
} from '../src/engine/feederLeg';
import {
  analyzeCommuteLocal,
  createDepartureReminderIcs as createAnalyzerIcs,
  formatWhatsAppSummary,
} from '../src/services/commuteAnalyzer';
import { formatCommuteBrief } from '../src/utils/commuteBrief';
import { createDepartureReminderIcs, generateIcsContent } from '../src/utils/icsExport';
import type { ScheduleRow } from '../src/types/commute';

const kurlaConnector = getConnectorById('kurla-bkc')!;
const sampleBaseResult = analyzeCommuteLocal({
  origin: 'Bhandup',
  destination: 'Kurla',
  departure_time: '09:00 AM',
  buffer_minutes: 30,
  mode: 'Train',
  advisories_text: '',
});

const sampleTrain: ScheduleRow = {
  id: 'train-1',
  mode: 'Train',
  lineOrRoute: 'Fast Local · 1',
  trainType: 'Fast',
  scheduledDeparture: '09:00 AM',
  adjustedDeparture: '09:00 AM',
  durationMins: 25,
  adjustedDurationMins: 25,
  status: 'Available',
  statusNote: 'Scheduled service',
  platformOrFrequency: 'Platform 1',
};

test('FEEDER_CONNECTORS includes the three issue examples with positive timings', () => {
  const pairs = FEEDER_CONNECTORS.map((c) => `${c.station}->${c.stopName}`);
  assert.ok(pairs.includes('Kurla->BKC'));
  assert.ok(pairs.includes('Ghatkopar->Powai'));
  assert.ok(pairs.includes('Andheri->SEEPZ'));

  for (const connector of FEEDER_CONNECTORS) {
    assert.ok(connector.rideMinutes > 0);
    assert.ok(connector.bufferMinutes >= 0);
  }
  assert.equal(getConnectorsForStation(' kurla ')[0]?.id, 'kurla-bkc');
});

test('buildFeederLeg computes totalMinutes and formatFeederLegLine describes breakdown', () => {
  const leg = buildFeederLeg(kurlaConnector);
  assert.equal(leg.totalMinutes, kurlaConnector.rideMinutes + kurlaConnector.bufferMinutes);
  const line = formatFeederLegLine(leg);
  assert.match(line, /Kurla → BKC/);
  assert.match(line, new RegExp(`\\+${leg.totalMinutes} min`));
  assert.match(line, new RegExp(`${leg.rideMinutes} min ride`));
  assert.match(line, new RegExp(`${leg.bufferMinutes} min buffer`));
});

test('addMinutesToClock handles normal and midnight rollover cases', () => {
  assert.equal(addMinutesToClock('09:30 AM', 20), '09:50 AM');
  assert.equal(addMinutesToClock('11:50 PM', 25), '12:15 AM');
  assert.equal(addMinutesToClock('23:45', 30), '12:15 AM');
  assert.equal(addMinutesToClock('invalid', 15), null);
});

test('withFeeder leaves baseResult untouched when disabled and never mutates it when enabled', () => {
  assert.strictEqual(withFeeder(sampleBaseResult, null), sampleBaseResult);
  assert.strictEqual(withFeeder(sampleBaseResult, undefined), sampleBaseResult);

  const originalShifts = sampleBaseResult.timeShifts.map((s) => ({ ...s }));
  const originalExplanation = sampleBaseResult.explanation;
  const originalCasual = sampleBaseResult.statusPingMessage.casual;

  const leg = buildFeederLeg(kurlaConnector);
  const enriched = withFeeder(sampleBaseResult, leg);

  assert.notStrictEqual(enriched, sampleBaseResult);
  assert.deepEqual(enriched.feederLeg, leg);

  // Arrival times shift forward by totalMinutes
  for (let i = 0; i < enriched.timeShifts.length; i++) {
    assert.equal(
      enriched.timeShifts[i].arrivalTime,
      addMinutesToClock(originalShifts[i].arrivalTime, leg.totalMinutes),
    );
  }
  assert.match(enriched.explanation, /BEST feeder/);
  assert.match(enriched.statusPingMessage.casual, /Kurla → BKC/);
  assert.match(enriched.statusPingMessage.formal, /Kurla → BKC/);

  // Original baseResult remains pure rail-only
  assert.equal(sampleBaseResult.feederLeg, undefined);
  assert.deepEqual(sampleBaseResult.timeShifts, originalShifts);
  assert.equal(sampleBaseResult.explanation, originalExplanation);
  assert.equal(sampleBaseResult.statusPingMessage.casual, originalCasual);

  // Disabling restores exact rail-only result immediately
  assert.strictEqual(withFeeder(sampleBaseResult, null), sampleBaseResult);
});

test('getDoorToDoorMinutes adds feeder minutes only when enabled', () => {
  const leg = buildFeederLeg(kurlaConnector);
  assert.equal(getDoorToDoorMinutes(35, null), 35);
  assert.equal(getDoorToDoorMinutes(35, leg), 35 + leg.totalMinutes);
});

test('formatWhatsAppSummary includes feeder leg and total ETA only when enabled', () => {
  const leg = buildFeederLeg(kurlaConnector);
  const railOnly = formatWhatsAppSummary({
    origin: 'Bhandup',
    destination: 'Kurla',
    departureTime: '09:00 AM',
    recommendedWindow: { label: 'Best window', departureTime: '09:00 AM', arrivalTime: '09:50 AM' },
    disruptionReason: 'No disruption',
  });
  assert.ok(!railOnly.includes('BEST feeder'));
  assert.ok(!railOnly.includes('Total ETA:'));

  const withLeg = formatWhatsAppSummary({
    origin: 'Bhandup',
    destination: 'Kurla',
    departureTime: '09:00 AM',
    recommendedWindow: { label: 'Best window', departureTime: '09:00 AM', arrivalTime: '10:10 AM' },
    disruptionReason: 'No disruption',
    feederLeg: leg,
  });
  assert.match(withLeg, /BEST feeder.*Kurla → BKC/);
  assert.match(withLeg, /Total ETA: 10:10 AM/);
});

test('formatCommuteBrief includes feeder leg and updates arrival ETA when enabled', () => {
  const leg = buildFeederLeg(kurlaConnector);
  const railOnly = formatCommuteBrief(sampleTrain, 'Bhandup', 'Kurla');
  assert.ok(railOnly.includes('Estimated arrival: 09:25 AM'));
  assert.ok(!railOnly.includes('BEST feeder'));

  const withLeg = formatCommuteBrief(sampleTrain, 'Bhandup', 'Kurla', 'en-IN', leg);
  assert.ok(withLeg.includes('BEST feeder'));
  assert.ok(withLeg.includes(`Estimated door-to-door arrival: ${addMinutesToClock('09:25 AM', leg.totalMinutes)}`));
});

test('ICS exports extend DTEND and include feeder leg without double-counting', () => {
  const unfold = (ics: string) => ics.replace(/\r?\n /g, '');
  const leg = buildFeederLeg(kurlaConnector); // 20 mins
  const eventDate = new Date('2026-12-03T02:00:00Z'); // 07:30 IST

  const extended = createDepartureReminderIcs({
    origin: 'Bhandup',
    destination: 'Kurla',
    departureTime: '09:00 AM',
    recommendedWindow: { label: 'Morning', departureTime: '09:00 AM', arrivalTime: '09:45 AM' },
    feederLeg: leg,
    eventDate,
  });
  assert.match(extended, /DTSTART;TZID=Asia\/Kolkata:20261203T090000/);
  assert.match(extended, /DTEND;TZID=Asia\/Kolkata:20261203T100500/);
  assert.match(unfold(extended), /BEST feeder/);

  const alreadyIncluded = createDepartureReminderIcs({
    origin: 'Bhandup',
    destination: 'Kurla',
    departureTime: '09:00 AM',
    recommendedWindow: { label: 'Morning', departureTime: '09:00 AM', arrivalTime: '10:05 AM' },
    feederLeg: leg,
    feederIncludedInArrival: true,
    eventDate,
  });
  assert.match(alreadyIncluded, /DTEND;TZID=Asia\/Kolkata:20261203T100500/);

  const analyzerExtended = createAnalyzerIcs({
    origin: 'Bhandup',
    destination: 'Kurla',
    departureTime: '09:00 AM',
    recommendedWindow: { label: 'Morning', departureTime: '09:00 AM', arrivalTime: '09:45 AM' },
    feederLeg: leg,
    eventDate,
  });
  assert.match(analyzerExtended, /DTEND;TZID=Asia\/Kolkata:20261203T100500/);
  assert.match(unfold(analyzerExtended), /BEST feeder/);

  const generated = generateIcsContent({
    origin: 'Bhandup',
    destination: 'Kurla',
    departureTime: '09:00 AM',
    arrivalTime: '09:45 AM',
    date: '2026-12-03',
    feederLeg: leg,
  });
  assert.match(unfold(generated), /BEST feeder/);
  assert.doesNotMatch(generated, /\r?\n\r?\n/);
});
