/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { NEARBY_STATIONS_MAP, type NearbyStationOption } from '../data/nearbyStations';
import { getWaterloggingHubInfo } from '../services/waterloggingRisk';
import type { AdvisoryItem, WeatherMode } from '../types/commute';

export type EndpointRole = 'origin' | 'destination';

export interface CriticalStationStatus {
  isCritical: true;
  source: 'waterlogging' | 'advisory';
  reason: string;
}

export interface NearbyAlternativeGroup {
  role: EndpointRole;
  station: string;
  reason: string;
  alternatives: NearbyStationOption[];
}

export interface NearbyContext {
  weatherMode?: WeatherMode;
  matchedAlerts?: readonly Pick<AdvisoryItem, 'severity' | 'affectedSegment' | 'summary' | 'rawText'>[];
}

const CRITICAL_ADVISORY_SEVERITIES = new Set<AdvisoryItem['severity']>(['Block', 'Cancellation']);

function normalizeStation(name: string): string {
  return name.trim().toLowerCase();
}

function mentionsStation(text: string, normalizedStation: string): boolean {
  if (!text || !normalizedStation) return false;
  const escaped = normalizedStation.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escaped}\\b`, 'i').test(text);
}

/**
 * Returns critical disruption info for a station when either:
 * - Heavy rain is active and the station is a critical waterlogging hub (e.g. Sion, Kurla), or
 * - A matched `Block` or `Cancellation` advisory targets the station directly.
 */
export function getCriticalStationStatus(
  stationName: string,
  { weatherMode = 'normal', matchedAlerts = [] }: NearbyContext = {},
): CriticalStationStatus | null {
  const normalized = normalizeStation(stationName);
  if (!normalized) return null;

  for (const alert of matchedAlerts) {
    if (!CRITICAL_ADVISORY_SEVERITIES.has(alert.severity)) continue;
    const fromMatch = normalizeStation(alert.affectedSegment?.from ?? '') === normalized;
    const toMatch = normalizeStation(alert.affectedSegment?.to ?? '') === normalized;
    const textMatch = mentionsStation(alert.summary || '', normalized) || mentionsStation(alert.rawText || '', normalized);
    if (fromMatch || toMatch || textMatch) {
      return {
        isCritical: true,
        source: 'advisory',
        reason: alert.summary || `${alert.severity} advisory near ${stationName.trim()}`,
      };
    }
  }

  if (weatherMode === 'heavy_rain') {
    const hub = getWaterloggingHubInfo(stationName, weatherMode);
    if (hub?.severity === 'critical') {
      return {
        isCritical: true,
        source: 'waterlogging',
        reason: `${hub.hubName} critical waterlogging`,
      };
    }
  }

  return null;
}

/**
 * Returns curated nearby alternatives for a hub, excluding the opposite trip endpoint
 * and prioritizing stations that are not themselves critically disrupted.
 */
export function getNearbyAlternatives(
  stationName: string,
  context: NearbyContext & { excludeStation?: string; limit?: number } = {},
): NearbyStationOption[] {
  const { excludeStation, limit = 3 } = context;
  const key = normalizeStation(stationName);
  const excluded = excludeStation ? normalizeStation(excludeStation) : '';
  const candidates = NEARBY_STATIONS_MAP[key];
  if (!candidates?.length || limit <= 0) return [];

  const filtered = candidates.filter((opt) => normalizeStation(opt.station) !== excluded);
  const clear: NearbyStationOption[] = [];
  const disrupted: NearbyStationOption[] = [];
  for (const opt of filtered) {
    if (getCriticalStationStatus(opt.station, context)) {
      disrupted.push(opt);
    } else {
      clear.push(opt);
    }
  }

  return [...clear, ...disrupted].slice(0, limit);
}

/**
 * Builds Step 3 nearby-alternative suggestion groups for origin and/or destination
 * whenever an endpoint has a critical advisory or critical heavy-rain waterlogging risk.
 */
export function getTripNearbyAlternatives(
  params: NearbyContext & { origin: string; destination: string; limit?: number },
): NearbyAlternativeGroup[] {
  const { origin, destination, weatherMode, matchedAlerts, limit = 3 } = params;
  const context: NearbyContext = { weatherMode, matchedAlerts };
  const groups: NearbyAlternativeGroup[] = [];

  for (const [role, station, other] of [
    ['origin', origin, destination],
    ['destination', destination, origin],
  ] as const) {
    const status = getCriticalStationStatus(station, context);
    if (!status) continue;
    const alternatives = getNearbyAlternatives(station, {
      ...context,
      excludeStation: other,
      limit,
    });
    if (alternatives.length === 0) continue;
    groups.push({
      role,
      station: station.trim(),
      reason: status.reason,
      alternatives,
    });
  }

  return groups;
}
