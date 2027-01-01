/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CORRIDOR_STATIONS } from '../data/mumbaiTransitData';
import type { MultiLegPlan } from '../engine/multiLegAnalyzer';
import type { ScheduleRow } from '../types/commute';

export interface HubTransferTipConfig {
  hub: 'Dadar' | 'Kurla' | 'Andheri' | 'Ghatkopar' | 'Thane' | 'CSMT';
  slug: 'dadar' | 'kurla' | 'andheri' | 'ghatkopar' | 'thane' | 'csmt';
  tipKey:
    | 'planner.step3.transferTips.hubs.dadar'
    | 'planner.step3.transferTips.hubs.kurla'
    | 'planner.step3.transferTips.hubs.andheri'
    | 'planner.step3.transferTips.hubs.ghatkopar'
    | 'planner.step3.transferTips.hubs.thane'
    | 'planner.step3.transferTips.hubs.csmt';
}

export const MAJOR_HUB_TRANSFER_TIPS: readonly HubTransferTipConfig[] = [
  {
    hub: 'Dadar',
    slug: 'dadar',
    tipKey: 'planner.step3.transferTips.hubs.dadar',
  },
  {
    hub: 'Kurla',
    slug: 'kurla',
    tipKey: 'planner.step3.transferTips.hubs.kurla',
  },
  {
    hub: 'Andheri',
    slug: 'andheri',
    tipKey: 'planner.step3.transferTips.hubs.andheri',
  },
  {
    hub: 'Ghatkopar',
    slug: 'ghatkopar',
    tipKey: 'planner.step3.transferTips.hubs.ghatkopar',
  },
  {
    hub: 'Thane',
    slug: 'thane',
    tipKey: 'planner.step3.transferTips.hubs.thane',
  },
  {
    hub: 'CSMT',
    slug: 'csmt',
    tipKey: 'planner.step3.transferTips.hubs.csmt',
  },
] as const;

const HUB_BY_LOWER_NAME = new Map<string, HubTransferTipConfig>(
  MAJOR_HUB_TRANSFER_TIPS.map((entry) => [entry.hub.toLowerCase(), entry]),
);

function findConfiguredHub(station: string | null | undefined): HubTransferTipConfig | null {
  if (!station) return null;
  return HUB_BY_LOWER_NAME.get(station.trim().toLowerCase()) ?? null;
}

function getRailCorridorStationsBetween(origin: string, destination: string): string[] {
  const normalizedOrigin = origin.trim().toLowerCase();
  const normalizedDestination = destination.trim().toLowerCase();
  if (!normalizedOrigin || !normalizedDestination || normalizedOrigin === normalizedDestination) {
    return [];
  }

  for (const [lineName, stations] of Object.entries(CORRIDOR_STATIONS)) {
    if (lineName.startsWith('BEST')) continue;
    const originIdx = stations.findIndex((s) => s.toLowerCase() === normalizedOrigin);
    const destIdx = stations.findIndex((s) => s.toLowerCase() === normalizedDestination);
    if (originIdx >= 0 && destIdx >= 0) {
      const start = Math.min(originIdx, destIdx);
      const end = Math.max(originIdx, destIdx);
      const slice = stations.slice(start, end + 1);
      return originIdx <= destIdx ? slice : [...slice].reverse();
    }
  }

  return [];
}

export interface RouteTransferTipParams {
  origin: string;
  destination: string;
  transferPlan?: MultiLegPlan | null;
  selectedTrip?: ScheduleRow | null;
}

/**
 * Returns configured major interchange hub tips for multi-leg routes
 * or routes passing through configured hubs (Dadar, Kurla, Andheri,
 * Ghatkopar, Thane, CSMT), ordered by relevance.
 */
export function getRouteTransferTips({
  origin,
  destination,
  transferPlan,
  selectedTrip,
}: RouteTransferTipParams): HubTransferTipConfig[] {
  const seen = new Set<string>();
  const matched: HubTransferTipConfig[] = [];

  const pushIfConfigured = (station: string | null | undefined) => {
    const config = findConfiguredHub(station);
    if (config && !seen.has(config.slug)) {
      seen.add(config.slug);
      matched.push(config);
    }
  };

  // 1. Prioritize actual multi-leg interchange hubs
  if (transferPlan?.transferDetails.length) {
    for (const transfer of transferPlan.transferDetails) {
      pushIfConfigured(transfer.hub);
    }
  }

  // 2. Check destination & origin endpoints
  pushIfConfigured(destination);
  pushIfConfigured(origin);

  // 3. Check explicit stopByStop stations on the selected trip
  if (selectedTrip?.stopByStop?.length) {
    for (const stop of selectedTrip.stopByStop) {
      pushIfConfigured(stop.station);
    }
  }

  // 4. For rail trips (or when no BEST trip is selected), check stations along the corridor
  if (selectedTrip?.mode !== 'BEST') {
    for (const station of getRailCorridorStationsBetween(origin, destination)) {
      pushIfConfigured(station);
    }
  }

  return matched;
}
