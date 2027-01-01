/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { AnalysisResult, CommuteModeFilter, WeatherMode } from '../types/commute';

export interface DebugSnapshotInput {
  origin: string;
  destination: string;
  travelTime: string;
  bufferMinutes: number;
  modeFilter: CommuteModeFilter;
  weatherMode: WeatherMode;
  rawAdvisoriesText: string;
  analysisResult?: AnalysisResult | null;
  activeView?: number;
}

export interface DebugSnapshotPayload {
  schema: 'mumbai-commute-debug-v1';
  inputs: {
    origin: string;
    destination: string;
    travelTime: string;
    bufferMinutes: number;
    modeFilter: CommuteModeFilter;
    weatherMode: WeatherMode;
  };
  advisoriesText: string;
  summary: {
    activeView: number | null;
    matchedAlertsCount: number;
    filteredAlertsCount: number;
    schedulesCount: number;
    verdict: string | null;
  };
}

const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]'],
  [/AIza[0-9A-Za-z_-]{10,}/g, '[redacted-key]'],
  [/sk-[A-Za-z0-9_-]{10,}/g, '[redacted-key]'],
  [/(api[_-]?key|token|secret|password)\s*[:=]\s*[^\s,;]+/gi, '$1=[redacted]'],
];

export function sanitizeDebugText(value: string): string {
  let out = value ?? '';
  for (const [pattern, replacement] of SECRET_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function buildDebugSnapshot(input: DebugSnapshotInput): DebugSnapshotPayload {
  return {
    schema: 'mumbai-commute-debug-v1',
    inputs: {
      origin: sanitizeDebugText(input.origin),
      destination: sanitizeDebugText(input.destination),
      travelTime: sanitizeDebugText(input.travelTime),
      bufferMinutes: input.bufferMinutes,
      modeFilter: input.modeFilter,
      weatherMode: input.weatherMode,
    },
    advisoriesText: sanitizeDebugText(input.rawAdvisoriesText),
    summary: {
      activeView: typeof input.activeView === 'number' ? input.activeView : null,
      matchedAlertsCount: input.analysisResult?.matchedAlerts.length ?? 0,
      filteredAlertsCount: input.analysisResult?.filteredAlerts.length ?? 0,
      schedulesCount: input.analysisResult?.schedules.length ?? 0,
      verdict: input.analysisResult?.verdict ?? null,
    },
  };
}

export function formatDebugSnapshotJson(input: DebugSnapshotInput): string {
  return JSON.stringify(buildDebugSnapshot(input), null, 2);
}
