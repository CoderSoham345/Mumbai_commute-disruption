/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BEST_BUS_ROUTES } from '../data/mumbaiTransitData';
import type {
  AnalysisResult,
  BestBusRoute,
  FeederAssessment,
  RerouteComparison,
  ScheduleRow,
} from '../types/commute';

export interface ScheduleDelta {
  baseDurationMins: number | null;
  adjustedDurationMins: number | null;
  durationDeltaMins: number;
  statusPill: 'Cancelled' | 'Diverted' | 'Curtailed' | null;
  hasChange: boolean;
}

export interface RouteOptionDelta {
  delayMins: number;
  statusPill: 'Rerouted' | 'Curtailed' | null;
  skippedStops: string[];
  hasChange: boolean;
}

/**
 * Derives unserved (skipped) stops strictly for curtailed BEST bus routes by comparing
 * canonical `BEST_BUS_ROUTES.stops` against `FeederAssessment.servedStops`.
 * Never infers skipped stops for rail services.
 */
export function getBestSkippedStops(
  routeNo: string | undefined,
  feederRoutes: FeederAssessment[] | undefined,
  busRoutes: BestBusRoute[] = BEST_BUS_ROUTES,
): string[] {
  if (!routeNo || !feederRoutes?.length) return [];
  const feeder = feederRoutes.find((f) => f.routeNo === routeNo);
  if (!feeder || feeder.status !== 'CURTAILED') return [];
  const busRoute = busRoutes.find((r) => r.routeNo === routeNo);
  if (!busRoute || !Array.isArray(feeder.servedStops)) return [];

  const served = new Set(
    feeder.servedStops
      .filter((s): s is string => typeof s === 'string')
      .map((s) => s.trim().toLowerCase()),
  );
  return busRoute.stops.filter((stop) => !served.has(stop.trim().toLowerCase()));
}

/**
 * Computes structured before/after delta details for a single schedule row.
 */
export function getScheduleDelta(row: ScheduleRow): ScheduleDelta {
  const baseDurationMins =
    Number.isFinite(row.durationMins) && row.durationMins > 0
      ? Math.round(row.durationMins)
      : null;
  const adjustedDurationMins =
    Number.isFinite(row.adjustedDurationMins) && row.adjustedDurationMins > 0
      ? Math.round(row.adjustedDurationMins)
      : null;
  const durationDeltaMins =
    baseDurationMins !== null &&
    adjustedDurationMins !== null &&
    adjustedDurationMins > baseDurationMins
      ? adjustedDurationMins - baseDurationMins
      : 0;

  let statusPill: ScheduleDelta['statusPill'] = null;
  if (row.status === 'Cancelled') {
    statusPill = 'Cancelled';
  } else if (row.status === 'Diverted' || row.routeStatus === 'DIVERTED') {
    statusPill = 'Diverted';
  } else if (row.routeStatus === 'CURTAILED') {
    statusPill = 'Curtailed';
  }

  return {
    baseDurationMins,
    adjustedDurationMins,
    durationDeltaMins,
    statusPill,
    hasChange: durationDeltaMins > 0 || statusPill !== null,
  };
}

/**
 * Computes structured delta details for a ranked route option.
 */
export function getRouteOptionDelta(
  route: RerouteComparison,
  feederRoutes?: FeederAssessment[],
  busRoutes: BestBusRoute[] = BEST_BUS_ROUTES,
): RouteOptionDelta {
  const delayMins = Number.isFinite(route.delayMins) && route.delayMins > 0
    ? Math.round(route.delayMins)
    : 0;

  let statusPill: RouteOptionDelta['statusPill'] = null;
  if (route.type === 'BEST') {
    if (route.feederStatus === 'DIVERTED') {
      statusPill = 'Rerouted';
    } else if (route.feederStatus === 'CURTAILED') {
      statusPill = 'Curtailed';
    }
  }

  const skippedStops =
    route.type === 'BEST' && route.feederStatus === 'CURTAILED'
      ? getBestSkippedStops(route.feederRouteNo, feederRoutes, busRoutes)
      : [];

  return {
    delayMins,
    statusPill,
    skippedStops,
    hasChange: delayMins > 0 || statusPill !== null || skippedStops.length > 0,
  };
}

/**
 * Builds a concise plain-text before/after disruption diff summary strictly from the
 * current `AnalysisResult`, omitting any unavailable optional fields.
 */
export function formatDiffSummary(
  analysisResult: AnalysisResult,
  origin: string,
  destination: string,
  busRoutes: BestBusRoute[] = BEST_BUS_ROUTES,
): string {
  const lines: string[] = ['DISRUPTION DIFF SUMMARY'];

  const cleanOrigin = origin.trim();
  const cleanDestination = destination.trim();
  if (cleanOrigin && cleanDestination) {
    lines.push(`Route: ${cleanOrigin} → ${cleanDestination}`);
  } else if (cleanOrigin || cleanDestination) {
    lines.push(`Route: ${cleanOrigin || cleanDestination}`);
  }

  if (analysisResult.verdict?.trim()) {
    lines.push(`Verdict: ${analysisResult.verdict.trim()}`);
  }
  if (analysisResult.estimatedDelay?.trim()) {
    lines.push(`Estimated delay: ${analysisResult.estimatedDelay.trim()}`);
  }
  if (Number.isFinite(analysisResult.matchedCount)) {
    lines.push(`Matched disruptions: ${analysisResult.matchedCount}`);
  }

  const changedRoutes = (analysisResult.reroutes ?? [])
    .map((route) => ({ route, delta: getRouteOptionDelta(route, analysisResult.feederRoutes, busRoutes) }))
    .filter(({ delta }) => delta.hasChange);

  if (changedRoutes.length > 0) {
    lines.push('', 'Changed route options:');
    for (const { route, delta } of changedRoutes) {
      const parts: string[] = [];
      if (delta.delayMins > 0) parts.push(`+${delta.delayMins}m`);
      if (delta.statusPill) parts.push(delta.statusPill);
      lines.push(`- ${route.name}: ${parts.join(', ')}`);
    }
  }

  const changedSchedules = (analysisResult.schedules ?? [])
    .map((row) => ({ row, delta: getScheduleDelta(row) }))
    .filter(({ delta }) => delta.hasChange);

  if (changedSchedules.length > 0) {
    lines.push('', 'Changed schedules:');
    for (const { row, delta } of changedSchedules) {
      const parts: string[] = [];
      if (delta.durationDeltaMins > 0 && delta.baseDurationMins !== null && delta.adjustedDurationMins !== null) {
        parts.push(`${delta.baseDurationMins}m → ${delta.adjustedDurationMins}m (+${delta.durationDeltaMins}m)`);
      }
      if (delta.statusPill) parts.push(delta.statusPill);
      lines.push(`- ${row.lineOrRoute}: ${parts.join(', ')}`);
    }
  }

  const curtailedFeeders = (analysisResult.feederRoutes ?? [])
    .filter((f) => f.status === 'CURTAILED')
    .map((f) => ({
      routeNo: f.routeNo,
      skipped: getBestSkippedStops(f.routeNo, analysisResult.feederRoutes, busRoutes),
    }))
    .filter((entry) => entry.skipped.length > 0);

  if (curtailedFeeders.length > 0) {
    lines.push('', 'BEST skipped stops:');
    for (const entry of curtailedFeeders) {
      lines.push(`- ${entry.routeNo}: ${entry.skipped.join(', ')}`);
    }
  }

  if (changedRoutes.length === 0 && changedSchedules.length === 0 && curtailedFeeders.length === 0) {
    lines.push('No route or schedule deltas detected.');
  }

  return lines.join('\n');
}
