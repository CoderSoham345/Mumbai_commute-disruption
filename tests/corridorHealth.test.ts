import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { deriveCorridorHealth } from '../src/utils/corridorHealth';
import { MAP_CORRIDORS } from '../src/utils/corridorFilter';
import { CorridorHealthStrip } from '../src/components/CorridorHealthStrip';

test('empty advisory text reports every corridor normal in ribbon order', () => {
  const health = deriveCorridorHealth('');
  assert.deepEqual(health.map((item) => item.corridor), [...MAP_CORRIDORS]);
  assert.ok(health.every((item) => item.status === 'Normal'));
});

test('advisories map to delayed or disrupted and worst severity wins per corridor', () => {
  const raw = [
    '[Central Line] Mega block between Matunga and Mulund.',
    '[Western Line] Fast trains running 10 mins late.',
    '[Harbour Line] Signal failure near Vashi.',
    '[Trans-Harbour] Overhead equipment maintenance near Airoli.',
    '[BEST] Route 398 Ltd diverted via JVLR.',
    '[Central Line] Minor delay near Dadar.',
    '[Western Line] Trains cancelled between Bandra and Borivali.',
  ].join('\n---\n');

  const health = Object.fromEntries(deriveCorridorHealth(raw).map((item) => [item.corridor, item.status]));
  assert.deepEqual(health, {
    Central: 'Disrupted',
    Western: 'Disrupted',
    Harbour: 'Delayed',
    'Trans-Harbour': 'Delayed',
    BEST: 'Disrupted',
  });
});

test('trans-harbour text is attributed to Trans-Harbour instead of Harbour', () => {
  const health = Object.fromEntries(
    deriveCorridorHealth('[Harbour Line] Technical snag in trans-harbour local near Nerul.').map(
      (item) => [item.corridor, item.status],
    ),
  );
  assert.equal(health['Trans-Harbour'], 'Delayed');
  assert.equal(health.Harbour, 'Normal');
});

test('strip exposes text status labels, tooltips, and horizontal scroll containment', () => {
  const html = renderToStaticMarkup(
    React.createElement(CorridorHealthStrip, {
      health: deriveCorridorHealth('[Central Line] Mega block between Matunga and Mulund.'),
      onSelectCorridor: () => {},
    }),
  );

  assert.match(html, /aria-label="Corridor health overview"/);
  assert.match(html, /overflow-x-auto/);
  assert.match(html, /aria-label="Central: Disrupted"/);
  assert.match(html, /title="Central: Disrupted"/);
  assert.match(html, /aria-label="Western: Normal"/);
  assert.equal((html.match(/<button/g) ?? []).length, 5);
});
