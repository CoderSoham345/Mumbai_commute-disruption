import test from 'node:test';
import assert from 'node:assert/strict';
import { getParserDiagnostics } from '../src/utils/parserDiagnostics';
import { SUNDAY_MEGA_BLOCK_PACK, WEEKDAY_PEAK_PACK } from '../src/services/commuteAnalyzer';

test('counts alerts and corridors in the sample packs with nothing unmatched', () => {
  for (const pack of [SUNDAY_MEGA_BLOCK_PACK, WEEKDAY_PEAK_PACK]) {
    const result = getParserDiagnostics(pack);
    assert.equal(result.matchedCount, 4);
    assert.equal(result.corridors.length, 4);
    assert.deepEqual(result.unmatched, []);
  }
});

test('reports unrelated lines, including emoji and CRLF input', () => {
  const result = getParserDiagnostics('Good morning 🌧️\r\n\r\n[Western Line] Trains running late.\r\n---\r\nStay safe all');
  assert.equal(result.matchedCount, 1);
  assert.deepEqual(result.corridors, ['Western']);
  assert.deepEqual(result.unmatched, ['Good morning 🌧️', 'Stay safe all']);
});

test('empty and whitespace-only input resets the counts', () => {
  for (const text of ['', '  \n\n ', '---']) {
    assert.deepEqual(getParserDiagnostics(text), { matchedCount: 0, corridors: [], unmatched: [] });
  }
});
