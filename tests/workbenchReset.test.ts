import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultPlannerSnapshot,
  DEFAULT_WORKBENCH_BUFFER_MINUTES,
  DEFAULT_WORKBENCH_DESTINATION,
  DEFAULT_WORKBENCH_MODE_FILTER,
  DEFAULT_WORKBENCH_ORIGIN,
  DEFAULT_WORKBENCH_TRAVEL_TIME,
  DEFAULT_WORKBENCH_WEATHER_MODE,
  isPlannerAtDefault,
  PlannerSnapshot,
  UNDO_TOAST_DURATION_MS,
} from '../src/utils/workbenchReset';

const SAMPLE_DEFAULT_ADVISORY = '[Central Line] Default mega block advisory.';

test('UNDO_TOAST_DURATION_MS is 5000ms (5 seconds)', () => {
  assert.equal(UNDO_TOAST_DURATION_MS, 5000);
});

test('createDefaultPlannerSnapshot returns expected default values', () => {
  const snapshot = createDefaultPlannerSnapshot(SAMPLE_DEFAULT_ADVISORY);
  assert.deepEqual(snapshot, {
    origin: DEFAULT_WORKBENCH_ORIGIN,
    destination: DEFAULT_WORKBENCH_DESTINATION,
    travelTime: DEFAULT_WORKBENCH_TRAVEL_TIME,
    bufferMinutes: DEFAULT_WORKBENCH_BUFFER_MINUTES,
    modeFilter: DEFAULT_WORKBENCH_MODE_FILTER,
    weatherMode: DEFAULT_WORKBENCH_WEATHER_MODE,
    rawAdvisoriesText: SAMPLE_DEFAULT_ADVISORY,
    selectedTimeShift: null,
    selectedTrip: null,
  });
});

test('isPlannerAtDefault returns true for default snapshot', () => {
  const snapshot = createDefaultPlannerSnapshot(SAMPLE_DEFAULT_ADVISORY);
  assert.equal(isPlannerAtDefault(snapshot, SAMPLE_DEFAULT_ADVISORY), true);
});

test('isPlannerAtDefault detects changes in every tracked planner field', () => {
  const base: PlannerSnapshot = createDefaultPlannerSnapshot(SAMPLE_DEFAULT_ADVISORY);

  assert.equal(isPlannerAtDefault({ ...base, origin: 'Dadar' }, SAMPLE_DEFAULT_ADVISORY), false);
  assert.equal(isPlannerAtDefault({ ...base, destination: 'Thane' }, SAMPLE_DEFAULT_ADVISORY), false);
  assert.equal(isPlannerAtDefault({ ...base, travelTime: '09:15 AM' }, SAMPLE_DEFAULT_ADVISORY), false);
  assert.equal(isPlannerAtDefault({ ...base, bufferMinutes: 60 }, SAMPLE_DEFAULT_ADVISORY), false);
  assert.equal(isPlannerAtDefault({ ...base, modeFilter: 'BEST' }, SAMPLE_DEFAULT_ADVISORY), false);
  assert.equal(isPlannerAtDefault({ ...base, weatherMode: 'heavy_rain' }, SAMPLE_DEFAULT_ADVISORY), false);
  assert.equal(
    isPlannerAtDefault({ ...base, rawAdvisoriesText: 'Custom advisory text' }, SAMPLE_DEFAULT_ADVISORY),
    false,
  );
});
