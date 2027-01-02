/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { FeederConnector } from '../types/commute';

/**
 * Rail-station to nearby BEST feeder connector stop lookup table.
 *
 * NOTE: `rideMinutes` and `bufferMinutes` values are realistic baseline
 * estimates (peak-hour traffic can push them higher). Please confirm the
 * exact timings and preferred route numbers with the maintainer before
 * merging if you want them aligned to a specific service/time window:
 * - Kurla → BKC: Route 321 (in `BEST_BUS_ROUTES`; A-310 also runs directly, ~10–15 min off-peak).
 * - Ghatkopar → Powai: No single direct BEST route guaranteed; ~30–45 min incl. transfer (e.g. A-386/A-387 → A-464/A-422).
 * - Andheri → SEEPZ: Route A-415 from Andheri (E) Agarkar Chowk (~15–20 min off-peak).
 */
export const FEEDER_CONNECTORS: readonly FeederConnector[] = [
  {
    id: 'kurla-bkc',
    station: 'Kurla',
    stopName: 'BKC',
    routeNo: '321',
    rideMinutes: 15,
    bufferMinutes: 5,
  },
  {
    id: 'ghatkopar-powai',
    station: 'Ghatkopar',
    stopName: 'Powai',
    rideMinutes: 30,
    bufferMinutes: 8,
  },
  {
    id: 'andheri-seepz',
    station: 'Andheri',
    stopName: 'SEEPZ',
    routeNo: 'A-415',
    rideMinutes: 18,
    bufferMinutes: 7,
  },
];

export function getConnectorById(id: string): FeederConnector | undefined {
  return FEEDER_CONNECTORS.find((connector) => connector.id === id);
}

export function getConnectorsForStation(station: string): FeederConnector[] {
  const normalized = station.trim().toLowerCase();
  if (!normalized) return [];
  return FEEDER_CONNECTORS.filter(
    (connector) => connector.station.trim().toLowerCase() === normalized,
  );
}
