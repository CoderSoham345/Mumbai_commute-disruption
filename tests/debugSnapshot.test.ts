/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEBUG_SNAPSHOT_KIND,
  DEBUG_SNAPSHOT_VERSION,
  MAX_ADVISORY_CHARS,
  buildDebugSnapshot,
  formatDebugSnapshot,
} from '../src/utils/debugSnapshot';
import type { AnalysisResult } from '../src/types/commute';

const result = {
  verdict: 'REROUTE NEEDED',
  estimatedDelay: '+12m',
  matchedCount: 1,
  filteredCount: 2,
  explanation: 'One advisory matches the route.',
  alternativeAction: 'Consider the Fast Local.',
  matchedAlerts: [
    {
      affectedSegment: { from: 'Matunga', to: 'Mulund' },
      corridor: 'Central',
      severity: 'Block',
    },
  ],
  filteredAlerts: [],
  schedules: [],
  mapAlerts: [],
  timeShifts: [],
  reroutes: [],
  statusPingMessage: { casual: 'ping', formal: 'ping' },
  engineMode: 'Backend API' as const,
} as unknown as AnalysisResult;

const input = {
  origin: 'Bhandup',
  destination: 'CSMT',
  travelTime: '12:30 PM',
  bufferMinutes: 30,
  modeFilter: 'All',
  weatherMode: 'normal',
  advisoriesText: '[Central Line] Mega block between Matunga and Mulund from 11:05 AM to 03:55 PM.',
  result,
};

test('the snapshot carries the planner inputs and the result summary', () => {
  const snapshot = buildDebugSnapshot(input);
  assert.equal(snapshot.kind, DEBUG_SNAPSHOT_KIND);
  assert.equal(snapshot.version, DEBUG_SNAPSHOT_VERSION);
  assert.deepEqual(snapshot.planner, {
    origin: 'Bhandup',
    destination: 'CSMT',
    departureTime: '12:30 PM',
    bufferMinutes: 30,
    modeFilter: 'All',
    weatherMode: 'normal',
  });
  assert.equal(snapshot.result?.verdict, 'REROUTE NEEDED');
  assert.equal(snapshot.result?.engineMode, 'Backend API');
  assert.deepEqual(snapshot.result?.matchedAlerts, [
    { from: 'Matunga', to: 'Mulund', corridor: 'Central', severity: 'Block' },
  ]);
  assert.equal(snapshot.result?.backendFailure, null);
});

test('the snapshot copies no field outside the allowed set', () => {
  const allowed = new Set([
    'kind',
    'version',
    'planner',
    'advisories',
    'result',
    'origin',
    'destination',
    'departureTime',
    'bufferMinutes',
    'modeFilter',
    'weatherMode',
    'text',
    'truncated',
    'verdict',
    'engineMode',
    'estimatedDelay',
    'matchedCount',
    'filteredCount',
    'matchedAlerts',
    'backendFailure',
    'from',
    'to',
    'corridor',
    'severity',
    'status',
    'kind',
  ]);
  const seen: string[] = [];
  const walk = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      seen.push(key);
      walk(child);
    }
  };
  walk(JSON.parse(formatDebugSnapshot(input)));
  for (const key of seen) {
    assert.ok(allowed.has(key), `unexpected key in snapshot: ${key}`);
  }
});

test('the snapshot never carries a backend url or anything that looks like a key', () => {
  const withSecret = {
    ...input,
    // A caller that tried to widen the snapshot must not get these through.
    backendBaseUrl: 'https://api.example.com/analyze?token=sk-live-123',
    apiKey: 'sk-live-123',
  } as unknown as typeof input;
  const text = formatDebugSnapshot(withSecret);
  assert.ok(!text.includes('sk-live-123'));
  assert.ok(!text.includes('api.example.com'));
  assert.ok(!text.includes('backendBaseUrl'));
});

test('a null result is reported as null instead of a half-filled object', () => {
  const snapshot = buildDebugSnapshot({ ...input, result: null });
  assert.equal(snapshot.result, null);
});

test('a failed backend call is reduced to its status and kind', () => {
  const failed = {
    ...result,
    engineMode: 'fallback' as const,
    backendFailure: {
      status: 429,
      kind: 'rate-limited',
      message: 'Too many requests - wait a moment and retry.',
      retryable: true,
      detail: 'x'.repeat(50),
    },
  } as unknown as AnalysisResult;
  const snapshot = buildDebugSnapshot({ ...input, result: failed });
  assert.deepEqual(snapshot.result?.backendFailure, { status: 429, kind: 'rate-limited' });
});

test('long advisory text is collapsed and truncated, and says so', () => {
  const long = `${'[Western Line] delay '.repeat(200)}\n\n second paragraph `;
  const snapshot = buildDebugSnapshot({ ...input, advisoriesText: long });
  assert.equal(snapshot.advisories.truncated, true);
  assert.equal(snapshot.advisories.text.length, MAX_ADVISORY_CHARS);
  assert.ok(snapshot.advisories.text.endsWith('…'));
  assert.ok(!snapshot.advisories.text.includes('\n'));
});

test('short advisory text is kept whole and marked untruncated', () => {
  const snapshot = buildDebugSnapshot({ ...input, advisoriesText: '  [Harbour]  delay  ' });
  assert.deepEqual(snapshot.advisories, { text: '[Harbour] delay', truncated: false });
});

test('the formatted snapshot is valid JSON that round-trips', () => {
  const text = formatDebugSnapshot(input);
  const parsed = JSON.parse(text);
  assert.deepEqual(parsed, buildDebugSnapshot(input));
  assert.ok(text.includes('\n  "planner"'));
});
