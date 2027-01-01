import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ShareCalendarExport } from '../src/components/SimulatorVerdictPanel';
import { buildRouteShareUrl } from '../src/hooks/useRouteQuerySync';
import { formatWhatsAppSummary } from '../src/services/commuteAnalyzer';
import type { AnalysisResult } from '../src/types/commute';
import { buildWhatsAppShareUrl } from '../src/utils/share';

test('WhatsApp link carries reserved characters, newlines, emoji and a nested link intact', () => {
  const message = `Sion & Dadar / Kurla #1 +12 min, 50% slower %26\nsecond line\r\n🚆 ${buildRouteShareUrl('Bhandup Station (W)', 'Powai IIT Main Gate', '08:45 AM')}`;
  const url = new URL(buildWhatsAppShareUrl(message));
  assert.equal(url.searchParams.get('text'), message);
  assert.deepEqual([...url.searchParams.keys()], ['text']);
  assert.equal(url.hash, '');
});

test('WhatsApp link replaces a lone surrogate and keeps a valid emoji', () => {
  const url = new URL(buildWhatsAppShareUrl('a\uD83D b 🚆'));
  assert.equal(url.searchParams.get('text'), 'a\uFFFD b 🚆');
});

const summaryFor = (disruptionReason: string) => formatWhatsAppSummary({
  origin: 'Bhandup', destination: 'CSMT', departureTime: '12:30 PM',
  recommendedWindow: { label: 'Leave at selected time', departureTime: '12:30 PM' },
  disruptionReason,
});
const reasonFor = (input: string) => summaryFor(input).split('⚠️ Disruption: ')[1];

test('WhatsApp summary keeps a reason of 180 code points unchanged', () => {
  for (const reason of ['a'.repeat(180), '🚆'.repeat(180)]) assert.equal(reasonFor(reason), reason);
});

test('WhatsApp summary marks a reason cut at 180 code points with an ellipsis', () => {
  assert.equal(reasonFor('a'.repeat(181)), `${'a'.repeat(179)}…`);
});

test('WhatsApp summary trims whitespace before the ellipsis', () => {
  assert.equal(reasonFor(`${'a'.repeat(178)} bcd`), `${'a'.repeat(178)}…`);
});

test('WhatsApp summary does not split an emoji at the length limit', () => {
  // [input reason, expected reason]: emoji across UTF-16 unit 180, then emoji just before the ellipsis.
  for (const [input, expected] of [
    [`${'a'.repeat(179)}🚆`, `${'a'.repeat(179)}🚆`],
    [`${'a'.repeat(178)}🚆 tail`, `${'a'.repeat(178)}🚆…`],
  ]) {
    assert.equal(reasonFor(input), expected);
    assert.doesNotMatch(summaryFor(input), /\p{Surrogate}/u);
  }
});

test('share panel WhatsApp link carries the whole summary and commute link', () => {
  const analysisResult = {
    matchedAlerts: [{ rawText: 'Signal & points failure #2,\n+15 min' }],
    timeShifts: [{ label: 'Leave 20 mins later', departureTime: '09:05 AM', isBestWindow: true }],
  } as unknown as AnalysisResult;
  const html = renderToStaticMarkup(React.createElement(ShareCalendarExport, {
    analysisResult, origin: 'Bhandup', destination: 'CSMT', selectedTimeShift: null, departureTime: '08:45 AM',
  }));
  const href = html.match(/href="(https:\/\/wa\.me\/[^"]*)"/)?.[1].replace(/&amp;/g, '&');
  assert.ok(href);
  assert.equal(new URL(href).searchParams.get('text'), [
    '🚆 Commute alert: Bhandup → CSMT',
    '🕒 Selected departure: 08:45 AM',
    '✅ Recommended window: Leave 20 mins later (09:05 AM)',
    '⚠️ Disruption: Signal & points failure #2, +15 min',
    '',
    'Open this commute: https://auramumbaicommute.vercel.app/?origin=Bhandup&dest=CSMT&corridor=Central&time=08%3A45+AM',
  ].join('\n'));
});
