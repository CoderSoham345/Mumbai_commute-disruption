import assert from 'node:assert/strict';
import test from 'node:test';
import { EMPTY_ADVISORY_SAMPLES } from '../src/utils/emptyAdvisorySamples.ts';

test('provides 3 distinct empty-advisory quick-start sample chips', () => {
  assert.equal(EMPTY_ADVISORY_SAMPLES.length, 3);
  assert.deepEqual(
    EMPTY_ADVISORY_SAMPLES.map((s) => s.label),
    [
      'Sample: Central Mega-Block',
      'Sample: Heavy Rain Delay',
      'Sample: Harbour Signal Failure',
    ],
  );
  assert.equal(new Set(EMPTY_ADVISORY_SAMPLES.map((s) => s.id)).size, 3);
  for (const sample of EMPTY_ADVISORY_SAMPLES) {
    assert.ok(sample.text.trim().length > 20);
    assert.match(sample.text, /block|delay|late|divert|waterlog|signal/i);
  }
});
