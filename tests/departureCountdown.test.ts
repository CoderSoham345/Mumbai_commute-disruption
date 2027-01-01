import assert from 'node:assert/strict';
import test from 'node:test';
import { formatTimeUntilDeparture } from '../src/utils/departureCountdown.ts';

test('formats upcoming departure within the hour', () => {
  const now = new Date(2026, 11, 3, 8, 27);
  assert.equal(formatTimeUntilDeparture('08:45 AM', now), 'Leaves in 18m');
  assert.equal(formatTimeUntilDeparture('08:45', now), 'Leaves in 18m');
});

test('formats leaving now and departed minutes ago', () => {
  assert.equal(formatTimeUntilDeparture('08:45 AM', new Date(2026, 11, 3, 8, 45)), 'Leaving now');
  assert.equal(formatTimeUntilDeparture('08:45 AM', new Date(2026, 11, 3, 8, 49)), 'Departed 4m ago');
});

test('handles midnight rollover cleanly in both directions', () => {
  assert.equal(formatTimeUntilDeparture('12:10 AM', new Date(2026, 11, 3, 23, 52)), 'Leaves in 18m');
  assert.equal(formatTimeUntilDeparture('11:55 PM', new Date(2026, 11, 4, 0, 5)), 'Departed 10m ago');
});

test('returns null for invalid departure strings', () => {
  assert.equal(formatTimeUntilDeparture('invalid', new Date(2026, 11, 3, 8, 0)), null);
  assert.equal(formatTimeUntilDeparture('25:99', new Date(2026, 11, 3, 8, 0)), null);
});
