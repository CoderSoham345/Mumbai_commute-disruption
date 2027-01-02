import test from 'node:test';
import assert from 'node:assert/strict';
import { adjustFrequency, adjustScheduleRow, getDefaultServiceDay } from '../src/utils/serviceDay';
import type { ScheduleRow } from '../src/types/commute';

const bus: ScheduleRow = {
  id: 'b-398',
  mode: 'BEST',
  lineOrRoute: '398 Ltd',
  scheduledDeparture: '09:00 AM',
  adjustedDeparture: '09:00 AM',
  durationMins: 35,
  adjustedDurationMins: 35,
  status: 'Diverted',
  statusNote: 'Diverted via JVLR. Every 12 mins',
  platformOrFrequency: 'Every 12 mins',
};

test('only Sunday defaults to the weekend timetable', () => {
  assert.equal(getDefaultServiceDay(new Date(2027, 0, 2)), 'weekday'); // Saturday
  assert.equal(getDefaultServiceDay(new Date(2027, 0, 3)), 'weekend'); // Sunday
  assert.equal(getDefaultServiceDay(new Date(2027, 0, 4)), 'weekday'); // Monday
});

test('weekend frequency is scaled and rounded, other text is unchanged', () => {
  assert.equal(adjustFrequency('Every 12 mins', 'weekday'), 'Every 12 mins');
  assert.equal(adjustFrequency('Every 12 mins', 'weekend'), 'Every 18 mins');
  assert.equal(adjustFrequency('Every 15 mins', 'weekend'), 'Every 23 mins');
  assert.equal(adjustFrequency('Platform 2', 'weekend'), 'Platform 2');
});

test('weekend rows change bus intervals only and never edit the original', () => {
  const weekend = adjustScheduleRow(bus, 'weekend');
  assert.equal(weekend.platformOrFrequency, 'Every 18 mins');
  assert.equal(weekend.statusNote, 'Diverted via JVLR. Every 18 mins');
  assert.equal(bus.platformOrFrequency, 'Every 12 mins');

  const train: ScheduleRow = { ...bus, mode: 'Train', platformOrFrequency: 'Platform 2' };
  assert.equal(adjustScheduleRow(train, 'weekend'), train);
});

