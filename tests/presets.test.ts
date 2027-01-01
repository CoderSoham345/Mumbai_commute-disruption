 fix/58-safe-storage
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PRESETS, loadAllPresets, saveCustomPreset, deleteCustomPreset } from '../src/data/presets';

const key = 'aura_custom_commute_presets_v1';
const preset = { ...DEFAULT_PRESETS[0], id: 'custom-test', isCustom: true };

function mockWindow(t: TestContext, browser: object) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: browser });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else Reflect.deleteProperty(globalThis, 'window');
  });
}

function store(t: TestContext) {
  const data = new Map([['other', 'keep']]);
  mockWindow(t, { localStorage: {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
    removeItem: (k: string) => data.delete(k),
  } });
  return data;
}

test('invalid JSON, legacy objects and unusable lists clear only the preset key', t => {
  const data = store(t);
  for (const raw of ['', '{', 'null', '{}', '[null]', JSON.stringify([{ id: 'old' }])]) {
    data.set(key, raw);
    assert.deepEqual(loadAllPresets(), DEFAULT_PRESETS);
    assert.deepEqual([...data], [['other', 'keep']]);
  }
});

test('mixed lists keep valid routes and repair the stored list', t => {
  const data = store(t);
  const invalid = [{ origin: ' ' }, { travelTime: '25:90' }, { modeFilter: 'car' },
    { bufferMinutes: 241 }, { bufferMinutes: 1.5 }, { bufferMinutes: undefined }];
  data.set(key, JSON.stringify([...invalid.map(p => ({ ...preset, ...p })), preset]));
  assert.deepEqual(loadAllPresets(), [...DEFAULT_PRESETS, preset]);
  assert.deepEqual(JSON.parse(data.get(key)!), [preset]);
});

test('blocked storage access and failed writes or cleanup never break the planner', t => {
  const fail = () => { throw new Error('Storage unavailable'); };
  const browser = { get localStorage(): unknown { return fail(); } };
  mockWindow(t, browser);
  assert.deepEqual(loadAllPresets(), DEFAULT_PRESETS);
  assert.deepEqual(saveCustomPreset(preset), DEFAULT_PRESETS);
  Object.defineProperty(browser, 'localStorage', { value: { getItem: () => '{', removeItem: fail, setItem: fail } });
  assert.deepEqual(deleteCustomPreset(preset.id), DEFAULT_PRESETS);
});

test('saving and deleting still work after recovery', t => {
  const data = store(t);
  data.set(key, '{');
  const saved = saveCustomPreset({ ...preset, travelTime: '14:30' }).at(-1)!;
  assert.equal(saved.travelTime, '02:30 PM');
  assert.deepEqual(deleteCustomPreset(saved.id), DEFAULT_PRESETS);
});

import test, { beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PRESETS,
  MAX_SAVED_TRIPS,
  loadAllPresets,
  loadSavedTrips,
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
 main
