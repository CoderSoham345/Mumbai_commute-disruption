import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DiffSimulatorView, filterMatchedAlerts, getAdvisoryImpact } from '../src/components/DiffSimulatorView';
import type { AnalysisResult, MatchedAdvisory } from '../src/types/commute';

const sampleAlerts: MatchedAdvisory[] = [
  {
    id: 'adv-1',
    rawText: 'Central Line mega-block between Matunga and Mulund from 11:05 AM to 3:55 PM.',
    corridor: 'Central',
    severity: 'Block',
    affectedSegment: { from: 'Matunga', to: 'Mulund' },
    timeWindow: { start: '11:05 AM', end: '3:55 PM', isSpecified: true },
    summary: 'Central Line mega-block between Matunga and Mulund',
    isRelevant: true,
    matchReason: 'Central corridor and travel window match Bhandup -> CSMT',
  },
  {
    id: 'adv-2',
    rawText: 'BEST Bus 398 Ltd diverted via JVLR due to road work from 10:00 AM to 4:00 PM.',
    corridor: 'BEST',
    severity: 'Diversion',
    affectedSegment: { from: 'Bhandup', to: 'Powai' },
    timeWindow: { start: '10:00 AM', end: '4:00 PM', isSpecified: true },
    summary: 'BEST Bus 398 Ltd diverted via JVLR',
    isRelevant: true,
    matchReason: 'BEST corridor and travel window match Bhandup -> CSMT',
  },
  {
    id: 'adv-3',
    rawText: 'Western Line local delayed near Dadar due to signal failure.',
    corridor: 'Western',
    severity: 'Delay',
    affectedSegment: { from: 'Dadar', to: 'Bandra' },
    timeWindow: { start: '', end: '', isSpecified: false },
    summary: 'Western Line signal delay near Dadar',
    isRelevant: true,
    matchReason: 'Western corridor matches route',
  },
];

function makeResult(matchedAlerts: MatchedAdvisory[]): AnalysisResult {
  return {
    verdict: matchedAlerts.length > 0 ? 'REROUTE NEEDED' : 'NO IMPACT',
    estimatedDelay: matchedAlerts.length > 0 ? '+25m' : '0 mins',
    matchedCount: matchedAlerts.length,
    filteredCount: 0,
    explanation: 'Test analysis result',
    alternativeAction: 'Proceed carefully',
    matchedAlerts,
    filteredAlerts: [],
    schedules: [],
    mapAlerts: [],
    timeShifts: [],
    reroutes: [],
    statusPingMessage: { casual: 'test', formal: 'test' },
    engineMode: 'Client Preview',
  };
}

function renderView(matchedAlerts: MatchedAdvisory[]): string {
  return renderToStaticMarkup(
    React.createElement(DiffSimulatorView, {
      analysisResult: makeResult(matchedAlerts),
      selectedTimeShift: null,
      onSelectTimeShift: () => {},
      onUseBestTimeShiftInPing: () => {},
      origin: 'Bhandup',
      destination: 'CSMT',
      departureTime: '12:30 PM',
    }),
  );
}

test('default filters display all source disruptions, render filter chips, and hide Reset Filters', () => {
  assert.deepEqual(filterMatchedAlerts(sampleAlerts, [], []), sampleAlerts);

  const html = renderView(sampleAlerts);
  for (const alert of sampleAlerts) {
    assert.ok(html.includes(alert.summary), `expected alert ${alert.id} to render`);
  }
  assert.ok(html.includes('aria-label="Filter disruptions by corridor"'));
  assert.ok(html.includes('aria-label="Filter disruptions by severity"'));
  assert.ok(html.includes('aria-pressed="false"'));
  assert.ok(html.includes('aria-pressed="true"'));
  assert.ok(!html.includes('Reset Filters'));
  assert.ok(!html.includes('No disruptions match your filters'));
  assert.ok(html.includes('Filter advisories by impact'));
  assert.ok(html.includes('High Impact Only'));
});

test('advisory impact maps severity categories to impact levels', () => {
  assert.equal(getAdvisoryImpact('Block'), 'High');
  assert.equal(getAdvisoryImpact('Cancellation'), 'High');
  assert.equal(getAdvisoryImpact('Diversion'), 'Medium');
  assert.equal(getAdvisoryImpact('Delay'), 'Medium');
  assert.equal(getAdvisoryImpact('Maintenance'), 'Low');
  assert.equal(getAdvisoryImpact('General'), 'Low');
});

test('impact filter and high impact toggle narrow the advisory feed', () => {
  assert.deepEqual(filterMatchedAlerts(sampleAlerts, [], [], 'High').map((alert) => alert.id), ['adv-1']);
  assert.deepEqual(filterMatchedAlerts(sampleAlerts, [], [], 'Medium').map((alert) => alert.id), ['adv-2', 'adv-3']);
  assert.deepEqual(filterMatchedAlerts(sampleAlerts, [], [], 'Low'), []);
  assert.deepEqual(filterMatchedAlerts(sampleAlerts, [], [], 'All', true).map((alert) => alert.id), ['adv-1']);
  assert.deepEqual(filterMatchedAlerts(sampleAlerts, [], [], 'Low', true), []);
  });

test('a single selected filter narrows the disruption list', () => {
  assert.deepEqual(
    filterMatchedAlerts(sampleAlerts, ['Central'], []).map((a) => a.id),
    ['adv-1'],
  );
  assert.deepEqual(
    filterMatchedAlerts(sampleAlerts, [], ['Diversion']).map((a) => a.id),
    ['adv-2'],
  );
});

test('multiple selected filters combine with OR within category and AND across categories', () => {
  assert.deepEqual(
    filterMatchedAlerts(sampleAlerts, ['Central', 'BEST'], []).map((a) => a.id),
    ['adv-1', 'adv-2'],
  );
  assert.deepEqual(
    filterMatchedAlerts(sampleAlerts, ['Central', 'Western'], ['Delay']).map((a) => a.id),
    ['adv-3'],
  );
});

test('zero matching results produce an empty filtered list', () => {
  assert.deepEqual(filterMatchedAlerts(sampleAlerts, ['Harbour'], ['Cancellation']), []);
});

test('clearing all filters restores the complete original disruption list', () => {
  assert.equal(filterMatchedAlerts(sampleAlerts, ['Harbour'], ['Block']).length, 0);
  assert.deepEqual(filterMatchedAlerts(sampleAlerts, [], []), sampleAlerts);
});

test('empty, whitespace-only, and null advisory text renders the fallback in a uniform card', () => {
  const blankAlerts = ['', '   ', null].map((summary, index) => ({
    ...sampleAlerts[0],
    id: `blank-${index}`,
    summary,
    rawText: index === 1 ? ' \n\t ' : '',
  })) as unknown as MatchedAdvisory[];

  const html = renderView(blankAlerts);
  const fallback = 'Details currently unavailable — check official updates.';
  assert.equal(html.split(fallback).length - 1, blankAlerts.length);
  assert.equal(html.split('min-h-40').length - 1, blankAlerts.length);
  assert.equal(html.split('min-h-10').length - 1, blankAlerts.length);
});

test('a blank summary uses non-empty advisory detail instead of rendering blank space', () => {
  const detail = 'Harbour line services are suspended between Vadala Road and Mankhurd.';
  const html = renderView([{ ...sampleAlerts[0], summary: '  ', rawText: `  ${detail}  ` }]);

  assert.equal(html.split(detail).length - 1, 1);
  assert.ok(!html.includes('Details currently unavailable'));
});

test('genuinely empty source list renders no-disruptions status instead of filter empty state', () => {
  assert.deepEqual(filterMatchedAlerts([], [], []), []);
  assert.deepEqual(filterMatchedAlerts([], ['Harbour'], ['Block']), []);

  const html = renderView([]);
  assert.ok(html.includes('No matched disruptions for this route and time window.'));
  assert.ok(html.includes('role="status"'));
  assert.ok(!html.includes('No disruptions match your filters'));
  assert.ok(!html.includes('Reset Filters'));
});
