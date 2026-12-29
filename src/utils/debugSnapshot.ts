/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { AnalysisResult } from '../types/commute';

/**
 * A compact snapshot of the planner state for pasting into a bug report.
 *
 * Only the fields listed here are copied. The backend URL, any key or token
 * that may sit in it, and anything the browser knows about the person using
 * the app are deliberately left out: a snapshot ends up in a public issue.
 */

export const DEBUG_SNAPSHOT_KIND = 'mumbai-commute-debug';
export const DEBUG_SNAPSHOT_VERSION = 1;
export const MAX_ADVISORY_CHARS = 2000;

export interface DebugSnapshotInput {
  origin: string;
  destination: string;
  travelTime: string;
  bufferMinutes: number;
  modeFilter: string;
  weatherMode: string;
  advisoriesText: string;
  result: AnalysisResult | null;
}

export interface DebugSnapshot {
  kind: string;
  version: number;
  planner: {
    origin: string;
    destination: string;
    departureTime: string;
    bufferMinutes: number;
    modeFilter: string;
    weatherMode: string;
  };
  advisories: {
    text: string;
    truncated: boolean;
  };
  result: {
    verdict: string;
    engineMode: string;
    estimatedDelay: string;
    matchedCount: number;
    filteredCount: number;
    matchedAlerts: { from: string; to: string; corridor: string; severity: string }[];
    backendFailure: { status: number; kind: string } | null;
  } | null;
}

const trim = (value: string) => value.replace(/\s+/g, ' ').trim();

function advisorySnapshot(text: string): DebugSnapshot['advisories'] {
  const collapsed = trim(text);
  if (collapsed.length <= MAX_ADVISORY_CHARS) {
    return { text: collapsed, truncated: false };
  }
  return { text: `${collapsed.slice(0, MAX_ADVISORY_CHARS - 1)}…`, truncated: true };
}

function resultSnapshot(result: AnalysisResult | null): DebugSnapshot['result'] {
  if (!result) return null;
  return {
    verdict: result.verdict,
    engineMode: result.engineMode,
    estimatedDelay: result.estimatedDelay,
    matchedCount: result.matchedCount,
    filteredCount: result.filteredCount,
    matchedAlerts: (result.matchedAlerts ?? []).map((alert) => ({
      from: alert.affectedSegment.from,
      to: alert.affectedSegment.to,
      corridor: alert.corridor,
      severity: alert.severity,
    })),
    backendFailure: result.backendFailure
      ? { status: result.backendFailure.status, kind: result.backendFailure.kind }
      : null,
  };
}

export function buildDebugSnapshot(input: DebugSnapshotInput): DebugSnapshot {
  return {
    kind: DEBUG_SNAPSHOT_KIND,
    version: DEBUG_SNAPSHOT_VERSION,
    planner: {
      origin: trim(input.origin),
      destination: trim(input.destination),
      departureTime: trim(input.travelTime),
      bufferMinutes: input.bufferMinutes,
      modeFilter: input.modeFilter,
      weatherMode: input.weatherMode,
    },
    advisories: advisorySnapshot(input.advisoriesText),
    result: resultSnapshot(input.result),
  };
}

export function formatDebugSnapshot(input: DebugSnapshotInput): string {
  return JSON.stringify(buildDebugSnapshot(input), null, 2);
}
