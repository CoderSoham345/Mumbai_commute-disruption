import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestReturnTime } from '../src/utils/returnCommute';

test('suggests a return eight hours after the outbound departure', () => {
  assert.equal(suggestReturnTime('08:30 AM'), '04:30 PM');
  assert.equal(suggestReturnTime('12:30 PM'), '08:30 PM');
  assert.equal(suggestReturnTime('00:15'), '08:15 AM');
});

test('clamps to the last planner time and rejects invalid or exhausted times', () => {
  assert.equal(suggestReturnTime('08:00 PM'), '11:55 PM');
  assert.equal(suggestReturnTime('11:54 PM'), '11:55 PM');
  assert.equal(suggestReturnTime('11:55 PM'), null);
  assert.equal(suggestReturnTime('11:59 PM'), null);
  assert.equal(suggestReturnTime('invalid'), null);
});
