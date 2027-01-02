import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCandidateDepartures, CANDIDATE_CARD_COUNT } from '../src/utils/candidateDepartures';
import type { CommuteModeFilter, ScheduleRow } from '../src/types/commute';

// Local copy of the planner's clock format so this test does not depend on the analyzer module.
const formatTime = (minutes: number) => {
  const n = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(n / 60);
  return `${String(h % 12 || 12).padStart(2, '0')}:${String(n % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

const input = (modeFilter: CommuteModeFilter) => ({
  origin: 'CSMT',
  destination: 'Vidyavihar',
  travelMinutes: 12 * 60 + 30,
  modeFilter,
  formatTime,
});

const row = (id: string, mode: ScheduleRow['mode']): ScheduleRow => ({
  id, mode, lineOrRoute: id, scheduledDeparture: '12:30 PM', adjustedDeparture: '12:30 PM',
  durationMins: 20, adjustedDurationMins: 20, status: 'Available', statusNote: 'Scheduled service', platformOrFrequency: 'Platform 1',
});

test('zero departures for a short trip still gives three selectable train cards', () => {
  const result = buildCandidateDepartures([], input('All'));
  assert.equal(result.kind, 'results');
  assert.equal(result.candidates.length, CANDIDATE_CARD_COUNT);
  assert.equal(result.kind === 'results' && result.usedFallback, true);
  assert.ok(result.candidates.every((sch) => sch.mode === 'Train'));
  assert.deepEqual(result.candidates.map((sch) => sch.adjustedDeparture), ['12:30 PM', '12:36 PM', '12:44 PM']);
  assert.equal(new Set(result.candidates.map((sch) => sch.id)).size, CANDIDATE_CARD_COUNT);
  assert.deepEqual(result.candidates[0].stopByStop?.map((stop) => stop.station), ['CSMT', 'Vidyavihar']);
});

test('tops up a short list instead of leaving empty slots', () => {
  const result = buildCandidateDepartures([row('train-1', 'Train')], input('Train'));
  assert.equal(result.candidates.length, CANDIDATE_CARD_COUNT);
  assert.equal(result.candidates[0].id, 'train-1');
});

test('keeps real departures as they are when there are enough', () => {
  const rows = [row('a', 'Train'), row('b', 'Train'), row('c', 'BEST'), row('d', 'Train')];
  const result = buildCandidateDepartures(rows, input('All'));
  assert.deepEqual(result.candidates.map((sch) => sch.id), ['a', 'b', 'c']);
  assert.equal(result.kind === 'results' && result.usedFallback, false);
});

test('a BEST filter with no buses shows the empty state, not train cards', () => {
  const result = buildCandidateDepartures([row('train-1', 'Train')], input('BEST'));
  assert.deepEqual(result, { kind: 'filtered-out', candidates: [] });
});

test('a BEST filter with one bus shows just that bus', () => {
  const result = buildCandidateDepartures([row('bus-1', 'BEST'), row('train-1', 'Train')], input('BEST'));
  assert.deepEqual(result.candidates.map((sch) => sch.id), ['bus-1']);
});

test('fallback times wrap past midnight', () => {
  const result = buildCandidateDepartures([], { ...input('All'), travelMinutes: 23 * 60 + 50 });
  assert.deepEqual(result.candidates.map((sch) => sch.adjustedDeparture), ['11:50 PM', '11:56 PM', '12:04 AM']);
});
