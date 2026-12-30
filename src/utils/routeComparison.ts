/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CORRIDOR_STATIONS } from '../data/mumbaiTransitData';
import { resolveCorridorPath, type RailCorridor } from '../engine/interchangeGraph';
import type { ScheduleRow } from '../types/commute';
import { estimateCrowdComfort, type CrowdLevel } from './crowdComfort';

export type ExposureLevel = 'None' | 'Medium' | 'High';

export interface RouteSummary {
  id: string;
  name: string;
  departure: string;
  durationMins: number;
  /** Null when the stations cannot be placed on a rail corridor. */
  transfers: number | null;
  /** Null for services without a crowd estimate (BEST buses). */
  crowd: CrowdLevel | null;
  exposure: ExposureLevel;
}

export const MAX_PINNED_ROUTES = 2;

const LISTED_ROUTES = 3;
const COMPARED_BUSES = 3;

/**
 * Routes shown in Step 2. Comparing adds running buses, which otherwise sit
 * below the trains in "All Transit". A selected route always stays listed.
 */
export function routesToList(all: ScheduleRow[], isComparing: boolean, selectedId?: string): ScheduleRow[] {
  const listed = all.slice(0, LISTED_ROUTES);
  const rest = all.slice(LISTED_ROUTES);
  const buses = isComparing
    ? rest.filter((row) => row.mode === 'BEST' && row.status !== 'Cancelled').slice(0, COMPARED_BUSES)
    : [];
  const selected = rest.find((row) => row.id === selectedId && !buses.includes(row));
  return [...listed, ...buses, ...(selected ? [selected] : [])];
}

function railCorridorsFor(station: string): RailCorridor[] {
  const name = station.trim().toLowerCase();
  return Object.entries(CORRIDOR_STATIONS)
    .filter(([, stations]) => stations.some((s) => s.toLowerCase() === name))
    .map(([line]) => line.replace(/ Line$/, '') as RailCorridor);
}

/** Interchanges needed: BEST feeders run direct, trains change between corridors. */
export function countTransfers(mode: ScheduleRow['mode'], origin: string, destination: string): number | null {
  if (mode === 'BEST') return 0;
  const from = railCorridorsFor(origin);
  const to = railCorridorsFor(destination);
  if (from.length === 0 || to.length === 0) return null;
  if (from.some((corridor) => to.includes(corridor))) return 0;

  const hubCounts = from.flatMap((a) => to.map((b) => resolveCorridorPath(a, b).hubs.length)).filter((n) => n > 0);
  return hubCounts.length ? Math.min(...hubCounts) : null;
}

export function disruptionExposure(row: ScheduleRow): ExposureLevel {
  if (row.status === 'Cancelled') return 'High';
  const disrupted =
    row.status === 'Delayed' ||
    row.status === 'Diverted' ||
    row.status === 'Congested' ||
    row.routeStatus === 'DIVERTED' ||
    row.routeStatus === 'CURTAILED' ||
    row.adjustedDurationMins > row.durationMins;
  return disrupted ? 'Medium' : 'None';
}

export function summarizeRoute(row: ScheduleRow, origin: string, destination: string): RouteSummary {
  return {
    id: row.id,
    name: row.lineOrRoute,
    departure: row.adjustedDeparture,
    durationMins: row.adjustedDurationMins,
    transfers: countTransfers(row.mode, origin, destination),
    crowd: estimateCrowdComfort(row, origin, destination)?.level ?? null,
    exposure: disruptionExposure(row),
  };
}

/** Pins or unpins a route. A third pin is ignored. */
export function togglePinned(pinned: string[], id: string): string[] {
  if (pinned.includes(id)) return pinned.filter((p) => p !== id);
  return pinned.length < MAX_PINNED_ROUTES ? [...pinned, id] : pinned;
}

const EXPOSURE_RANK: Record<ExposureLevel, number> = { None: 0, Medium: 1, High: 2 };
const CROWD_RANK: Record<CrowdLevel, number> = { Low: 0, Moderate: 1, High: 2 };

/** Plain-language differences between two routes, one sentence per measure. */
export function describeDifferences(a: RouteSummary, b: RouteSummary): string[] {
  // Only a cancelled route is rated High; say so before comparing times.
  const lines: string[] = [a, b].filter((r) => r.exposure === 'High').map((r) => `${r.name} is cancelled.`);

  const minutes = Math.abs(a.durationMins - b.durationMins);
  if (minutes === 0) lines.push('Both take the same time.');
  else {
    const [faster, slower] = a.durationMins < b.durationMins ? [a, b] : [b, a];
    lines.push(`${faster.name} is ${minutes} min faster than ${slower.name}.`);
  }

  if (a.transfers === null || b.transfers === null) lines.push('Transfer count is not available for this trip.');
  else if (a.transfers === b.transfers) {
    lines.push(a.transfers === 0 ? 'Neither needs a transfer.' : `Both need ${a.transfers} transfer(s).`);
  } else {
    const [fewer, more] = a.transfers < b.transfers ? [a, b] : [b, a];
    lines.push(`${fewer.name} needs ${more.transfers! - fewer.transfers!} fewer transfer(s).`);
  }

  if (a.crowd === null || b.crowd === null) lines.push('Crowd level cannot be compared (no estimate for buses).');
  else if (a.crowd === b.crowd) lines.push(`Both have ${a.crowd.toLowerCase()} expected crowding.`);
  else {
    const calmer = CROWD_RANK[a.crowd] < CROWD_RANK[b.crowd] ? a : b;
    lines.push(`${calmer.name} is expected to be less crowded.`);
  }

  if (a.exposure === b.exposure) lines.push('Both have the same disruption exposure.');
  else {
    const safer = EXPOSURE_RANK[a.exposure] < EXPOSURE_RANK[b.exposure] ? a : b;
    lines.push(`${safer.name} is less exposed to disruption.`);
  }

  return lines;
}
