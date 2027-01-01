import test from 'node:test';
import assert from 'node:assert/strict';
import { scheduleDebounced, SLIDER_DEBOUNCE_MS, TEXT_DEBOUNCE_MS } from '../src/hooks/useDebounce';

test('exposes expected rate-limit-friendly debounce defaults', () => {
  assert.equal(TEXT_DEBOUNCE_MS, 250);
  assert.equal(SLIDER_DEBOUNCE_MS, 150);
});

test('scheduleDebounced eliminates intermediate triggers and fires only for latest settled value', async () => {
  const seen: string[] = [];
  let cancel = scheduleDebounced(30, () => seen.push('first'));
  cancel();
  cancel = scheduleDebounced(30, () => seen.push('second'));
  cancel();
  cancel = scheduleDebounced(30, () => seen.push('final'));

  assert.deepEqual(seen, []);
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.deepEqual(seen, ['final']);
  cancel();
});

test('scheduleDebounced cancellation prevents callback from firing', async () => {
  let called = false;
  const cancel = scheduleDebounced(25, () => {
    called = true;
  });
  cancel();

  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(called, false);
});
