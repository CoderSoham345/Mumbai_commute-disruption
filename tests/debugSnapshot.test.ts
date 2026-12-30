import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDebugSnapshot, formatDebugSnapshotJson } from '../src/utils/debugSnapshot';

test('buildDebugSnapshot captures planner inputs and summary without sensitive fields', () => {
  const snapshot = buildDebugSnapshot({
    origin: 'Bhandup',
    destination: 'CSMT',
    travelTime: '12:30 PM',
    bufferMinutes: 30,
    modeFilter: 'All',
    weatherMode: 'light_rain',
    rawAdvisoriesText: '[Central Line] Block near Matunga\napi_key=AIzaSySecretValue123456 token=mysecrettoken',
    activeView: 2,
  });

  assert.equal(snapshot.schema, 'mumbai-commute-debug-v1');
  assert.equal(snapshot.inputs.origin, 'Bhandup');
  assert.equal(snapshot.inputs.destination, 'CSMT');
  assert.equal(snapshot.inputs.weatherMode, 'light_rain');
  assert.equal(snapshot.summary.activeView, 2);
  assert.ok(!snapshot.advisoriesText.includes('AIzaSySecretValue123456'));
  assert.ok(!snapshot.advisoriesText.includes('mysecrettoken'));

  const json = formatDebugSnapshotJson({
    origin: 'Thane',
    destination: 'Vashi',
    travelTime: '09:00 AM',
    bufferMinutes: 15,
    modeFilter: 'Train',
    weatherMode: 'normal',
    rawAdvisoriesText: '',
  });
  const parsed = JSON.parse(json) as { schema: string; inputs: { origin: string } };
  assert.equal(parsed.schema, 'mumbai-commute-debug-v1');
  assert.equal(parsed.inputs.origin, 'Thane');
});
