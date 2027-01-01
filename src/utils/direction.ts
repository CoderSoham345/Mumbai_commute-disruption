import { CORRIDOR_STATIONS } from '../data/mumbaiTransitData';

export type RailDirectionCode =
  | 'UP'
  | 'DOWN'
  | 'BUS'
  | 'CROSS_CORRIDOR'
  | 'SAME_STATION'
  | 'UNKNOWN';

export interface JourneyDirection {
  code: RailDirectionCode;
  corridor: string | null;
  boundToward: string | null;
  label: string;
}

const RAIL_CORRIDORS = ['Central Line', 'Western Line', 'Harbour Line'] as const;
const BEST_CORRIDOR = 'BEST Bus Hubs & Corridors';

function findStationIndex(stations: string[], target: string): number {
  const normalized = target.toLowerCase();
  return stations.findIndex((station) => station.toLowerCase() === normalized);
}

function isKnownStation(station: string): boolean {
  return Object.values(CORRIDOR_STATIONS).some((list) => findStationIndex(list, station) >= 0);
}

/**
 * Purely derives the Mumbai transit journey direction from current origin and destination.
 * In Mumbai suburban rail, index 0 (CSMT / Churchgate) is the UP (southbound) terminus and
 * the far end (Kalyan / Virar / Panvel) is the DOWN (northbound/suburban) terminus.
 */
export function computeJourneyDirection(origin: string, destination: string): JourneyDirection {
  const from = origin.trim();
  const to = destination.trim();

  if (!from || !to) {
    return {
      code: 'UNKNOWN',
      corridor: null,
      boundToward: null,
      label: 'Select origin and destination',
    };
  }

  if (from.toLowerCase() === to.toLowerCase()) {
    return {
      code: 'SAME_STATION',
      corridor: null,
      boundToward: null,
      label: 'Same station (choose a different destination)',
    };
  }

  for (const line of RAIL_CORRIDORS) {
    const stations = CORRIDOR_STATIONS[line];
    if (!stations) continue;
    const fromIdx = findStationIndex(stations, from);
    const toIdx = findStationIndex(stations, to);

    if (fromIdx >= 0 && toIdx >= 0) {
      if (fromIdx > toIdx) {
        const terminus = stations[0];
        return {
          code: 'UP',
          corridor: line,
          boundToward: terminus,
          label: `${terminus}-bound (UP)`,
        };
      }
      const terminus = stations[stations.length - 1];
      return {
        code: 'DOWN',
        corridor: line,
        boundToward: terminus,
        label: `${terminus}-bound (DOWN)`,
      };
    }
  }

  const bestHubs = CORRIDOR_STATIONS[BEST_CORRIDOR] ?? [];
  if (findStationIndex(bestHubs, from) >= 0 && findStationIndex(bestHubs, to) >= 0) {
    return {
      code: 'BUS',
      corridor: BEST_CORRIDOR,
      boundToward: to,
      label: `${to}-bound (BEST)`,
    };
  }

  if (isKnownStation(from) && isKnownStation(to)) {
    return {
      code: 'CROSS_CORRIDOR',
      corridor: null,
      boundToward: to,
      label: `Interchange: ${from} → ${to}`,
    };
  }

  return {
    code: 'UNKNOWN',
    corridor: null,
    boundToward: to,
    label: `${from} → ${to}`,
  };
}
