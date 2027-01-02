import test, { beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PRESETS,
  MAX_SAVED_TRIPS,
  loadAllPresets,
  loadSavedTrips,
  reorderSavedTrips,
  resetSavedTripsWarning,
  saveCustomPreset,
} from '../src/data/presets';

const KEY = 'aura_custom_commute_presets_v1';
const store = new Map<string, string>();
(globalThis as any).window = {
  localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  },
};
const warn = mock.method(console, 'warn', () => {});

const trip = (n: number, extra: object = {}) => ({
  id: `custom-${n}`,
  label: `Trip ${n}`,
  origin: `Origin ${n}`,
  destination: 'CSMT',
  travelTime: '09:00 AM',
  bufferMinutes: 30,
  modeFilter: 'All',
  ...extra,
});
const seed = (value: unknown) => store.set(KEY, JSON.stringify(value));
const ids = () => loadSavedTrips().map((t) => t.id);

beforeEach(() => {
  store.clear();
  warn.mock.resetCalls();
  resetSavedTripsWarning();
});

test('malformed JSON falls back to defaults and warns once', () => {
  store.set(KEY, '{not json');
  assert.deepEqual(loadAllPresets(), DEFAULT_PRESETS);
  loadAllPresets();
  assert.equal(warn.mock.callCount(), 1);
});

test('non-array data falls back to defaults', () => {
  seed({ trips: [] });
  assert.deepEqual(loadAllPresets(), DEFAULT_PRESETS);
});

test('entries with missing or invalid fields are stripped', () => {
  seed([
    null,
    'x',
    trip(1, { origin: undefined }),
    trip(2, { destination: '  ' }),
    trip(3, { travelTime: '99:99' }),
    trip(4, { bufferMinutes: '30' }),
    trip(5, { modeFilter: 'Metro' }),
    trip(6),
  ]);
  assert.deepEqual(ids(), ['custom-6']);
});

test('identical routes are deduplicated, keeping the newest', () => {
  seed([trip(1), trip(2, { origin: 'origin 1' })]);
  assert.deepEqual(ids(), ['custom-2']);
});

test('more than the limit keeps the newest entries', () => {
  seed([1, 2, 3, 4, 5, 6, 7].map((n) => trip(n)));
  assert.equal(loadSavedTrips().length, MAX_SAVED_TRIPS);
  assert.deepEqual(ids(), [3, 4, 5, 6, 7].map((n) => `custom-${n}`));
});

test('saving past the limit drops the oldest trip', () => {
  seed([1, 2, 3, 4, 5].map((n) => trip(n)));
  const { id, ...next } = trip(6, { modeFilter: 'Train' as const });
  saveCustomPreset(next as Parameters<typeof saveCustomPreset>[0]);
  assert.deepEqual(loadSavedTrips().map((t) => t.label), [2, 3, 4, 5, 6].map((n) => `Trip ${n}`));
});

test('valid data loads without a warning', () => {
  seed([trip(1)]);
  assert.deepEqual(ids(), ['custom-1']);
  assert.equal(warn.mock.callCount(), 0);
});

test('reordering saved trips persists and keeps defaults first', () => {
  seed([trip(1), trip(2), trip(3)]);
  const all = reorderSavedTrips(['custom-3', 'custom-1', 'custom-2']);
  assert.deepEqual(ids(), ['custom-3', 'custom-1', 'custom-2']);
  assert.deepEqual(all.map((t) => t.id), [
    ...DEFAULT_PRESETS.map((p) => p.id),
    'custom-3',
    'custom-1',
    'custom-2',
  ]);
});

test('reordering ignores unknown or duplicate ids and preserves unlisted trips', () => {
  seed([trip(1), trip(2), trip(3)]);
  reorderSavedTrips(['custom-2', 'missing', 'custom-2', 'custom-1']);
  assert.deepEqual(ids(), ['custom-2', 'custom-1', 'custom-3']);
});
