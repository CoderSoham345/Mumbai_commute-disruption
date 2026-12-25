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
