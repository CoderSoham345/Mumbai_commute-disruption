
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PRESETS,
  deleteCustomPreset,
  saveCustomPreset,
} from '../src/data/presets';

const STORAGE_KEY = 'aura_custom_commute_presets_v1';

function createMockStorage() {
  const data = new Map<string, string>();

  return {
    getItem(key: string) {
      return data.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

const originalWindow = globalThis.window;

afterEach(() => {
  if (originalWindow === undefined) {
    Reflect.deleteProperty(globalThis, 'window');
  } else {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      writable: true,
      value: originalWindow,
    });
  }
});

describe('custom commute presets', () => {
  it('deletes a custom preset successfully', () => {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { localStorage: createMockStorage() },
    });

    const saved = saveCustomPreset({
      label: 'Test route',
      origin: 'A',
      destination: 'B',
      travelTime: '09:00 AM',
      bufferMinutes: 15,
      modeFilter: 'All',
    });

    const customPreset = saved.find(
      (preset) => preset.label === 'Test route',
    );

    assert.ok(customPreset);

    const result = deleteCustomPreset(customPreset.id);

    assert.equal(result.success, true);
    assert.equal(
      result.presets.some((preset) => preset.id === customPreset.id),
      false,
    );
  });

  it('returns failure when the preset does not exist', () => {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { localStorage: createMockStorage() },
    });

    const result = deleteCustomPreset('missing-preset');

    assert.equal(result.success, false);
    assert.deepEqual(result.presets, DEFAULT_PRESETS);
  });

  it('returns failure when local storage cannot save the deletion', () => {
    const data = new Map<string, string>();

    data.set(
      STORAGE_KEY,
      JSON.stringify([
        {
          id: 'custom-existing',
          label: 'Existing route',
          origin: 'A',
          destination: 'B',
          travelTime: '09:00 AM',
          bufferMinutes: 15,
          modeFilter: 'All',
          isCustom: true,
        },
      ]),
    );

    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (key: string) => data.get(key) ?? null,
          setItem: () => {
            throw new Error('Storage unavailable');
          },
        },
      },
    });

    const result = deleteCustomPreset('custom-existing');

    assert.equal(result.success, false);
  });
});
