import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP_CORRIDORS, allCorridorsActive, isSoloed, soloCorridor, toggleCorridor } from '../src/utils/corridorFilter';

const ALL = [...MAP_CORRIDORS];

test('clicking a chip dims that corridor and clicking again brings it back in chip order', () => {
  const dimmed = toggleCorridor(ALL, 'Western');
  assert.deepEqual(dimmed, ['Central', 'Harbour', 'Trans-Harbour', 'BEST']);
  assert.deepEqual(toggleCorridor(dimmed, 'Western'), ALL);
});

test('turning off the last corridor shows them all again instead of an empty map', () => {
  assert.deepEqual(toggleCorridor(['Harbour'], 'Harbour'), ALL);
});

test('solo shows only that corridor, and soloing it again shows all', () => {
  const solo = soloCorridor(ALL, 'Trans-Harbour');
  assert.deepEqual(solo, ['Trans-Harbour']);
  assert.ok(isSoloed(solo, 'Trans-Harbour'));
  assert.ok(!isSoloed(solo, 'Central'));
  assert.deepEqual(soloCorridor(solo, 'Trans-Harbour'), ALL);
});

test('soloing a different corridor switches focus to it', () => {
  assert.deepEqual(soloCorridor(['Central'], 'BEST'), ['BEST']);
});

test('toggling a corridor back on from solo adds it next to the soloed one', () => {
  assert.deepEqual(toggleCorridor(['Harbour'], 'Central'), ['Central', 'Harbour']);
  assert.ok(!allCorridorsActive(['Central', 'Harbour']));
  assert.ok(allCorridorsActive(ALL));
});
