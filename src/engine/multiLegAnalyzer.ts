import { CORRIDOR_LINES, CORRIDOR_STATIONS } from "../data/mumbaiTransitData";
import type {
  RoutePathProvenance,
  TransitRoutePath,
  WeatherMode,
} from "../types/commute";
import {
  calculateTransferBuffer,
  findInterchangeHub,
  isTransferLine,
  INTERCHANGE_GRAPH,
  resolveCorridorPath,
  type InterchangeHub,
  type RailCorridor,
  type TransferBufferDetail,
  type TransferCrowdLevel,
  type TransferLine,
} from "./interchangeGraph";

export interface TripLeg {
  legNumber: number;
  corridor: TransferLine;
  origin: string;
  destination: string;
}

export interface MultiLegPlan {
  isMultiCorridor: boolean;
  corridors: TransferLine[];
  legs: TripLeg[];
  transfers: InterchangeHub[];
  transferDetails: TransferBufferDetail[];
  totalTransferBufferMins: number;
  routeProvenance: RoutePathProvenance;
}

export type TripRoutePath = TransitRoutePath;

interface TransferConditions {
  crowdLevel?: TransferCrowdLevel;
  weatherMode?: WeatherMode;
  departureTime?: string;
}

const EMPTY_CONDITIONS: Required<TransferConditions> = {
  crowdLevel: "Low",
  weatherMode: "normal",
  departureTime: "",
};

function createTransferDetails(
  corridors: TransferLine[],
  hubs: InterchangeHub[],
  conditions: TransferConditions
): TransferBufferDetail[] {
  return hubs.map((hub, index) =>
    calculateTransferBuffer(
      hub,
      corridors[index],
      corridors[index + 1],
      conditions.crowdLevel ?? EMPTY_CONDITIONS.crowdLevel,
      conditions.weatherMode ?? EMPTY_CONDITIONS.weatherMode,
      conditions.departureTime
    )
  );
}

export function splitCrossCorridorTrip(params: {
  origin: string;
  destination: string;
  fromCorridor: TransferLine;
  toCorridor: TransferLine;
  corridorPath?: TransferLine[];
  hubPath?: string[];
  routeProvenance?: RoutePathProvenance;
} & TransferConditions): MultiLegPlan {
  const {
    origin,
    destination,
    fromCorridor,
    toCorridor,
    corridorPath,
    hubPath,
  } = params;
  const resolvedPath = resolveCorridorPath(fromCorridor, toCorridor);
  const corridors = corridorPath ?? resolvedPath.corridors;
  const hubs = corridorPath
    ? corridors.slice(1).flatMap((corridor, index) => {
        const hub = hubPath?.[index]
          ? INTERCHANGE_GRAPH.find(
              (candidate) =>
                candidate.station.toLowerCase() ===
                  hubPath[index].trim().toLowerCase() &&
                candidate.corridors.includes(corridors[index]) &&
                candidate.corridors.includes(corridor)
            )
          : findInterchangeHub(corridors[index], corridor);
        return hub ? [hub] : [];
      })
    : resolvedPath.hubs;

  if (
    (corridorPath &&
      (corridors.length === 0 ||
        hubs.length !== corridors.length - 1 ||
        (hubPath && hubPath.length !== corridors.length - 1))) ||
    corridors.length === 1 ||
    hubs.length === 0
  ) {
    return {
      isMultiCorridor: false,
      corridors: [fromCorridor],
      legs: [{ legNumber: 1, corridor: fromCorridor, origin, destination }],
      transfers: [],
      transferDetails: [],
      totalTransferBufferMins: 0,
      routeProvenance: params.routeProvenance ?? "inferred",
    };
  }

  const legs: TripLeg[] = [];
  let currentOrigin = origin;

  for (let i = 0; i < corridors.length; i++) {
    const isLast = i === corridors.length - 1;
    const legDestination = isLast ? destination : hubs[i].station;
    legs.push({
      legNumber: i + 1,
      corridor: corridors[i],
      origin: currentOrigin,
      destination: legDestination,
    });
    currentOrigin = legDestination;
  }

  const transferDetails = createTransferDetails(corridors, hubs, params);

  return {
    isMultiCorridor: true,
    corridors,
    legs,
    transfers: hubs,
    transferDetails,
    totalTransferBufferMins: transferDetails.reduce(
      (sum, transfer) => sum + transfer.totalMins,
      0
    ),
    routeProvenance: params.routeProvenance ?? "inferred",
  };
}

const CORRIDOR_STATION_LISTS: [RailCorridor, readonly string[]][] = [
  ["Central", CORRIDOR_STATIONS["Central Line"] ?? []],
  ["Western", CORRIDOR_STATIONS["Western Line"] ?? []],
  ["Harbour", CORRIDOR_STATIONS["Harbour Line"] ?? []],
  [
    "Trans-Harbour",
    CORRIDOR_LINES.find((line) => line.name === "Trans-Harbour")?.nodes ?? [],
  ],
];

function isRailCorridor(corridor: TransferLine): corridor is RailCorridor {
  return corridor !== "Metro Line 1" && corridor !== "Monorail";
}

function stationIndex(station: string, corridor: RailCorridor): number {
  const stations =
    CORRIDOR_STATION_LISTS.find(([candidate]) => candidate === corridor)?.[1] ?? [];
  return stations.findIndex(
    (candidate) => candidate.toLowerCase() === station.trim().toLowerCase()
  );
}

function routePathHasConnectedHubs(routePath: TripRoutePath): boolean {
  return routePath.hubs.every((station, index) =>
    INTERCHANGE_GRAPH.some(
      (hub) =>
        hub.station.toLowerCase() === station.trim().toLowerCase() &&
        hub.corridors.includes(routePath.corridors[index]) &&
        hub.corridors.includes(routePath.corridors[index + 1])
    )
  );
}

function routePathHasStationOrder(routePath: TripRoutePath): boolean {
  const stationOrders = new Map<RailCorridor, number[]>();
  const finalIndex = routePath.corridors.length - 1;

  for (let index = 0; index < routePath.corridors.length; index++) {
    const corridor = routePath.corridors[index];
    if (!isRailCorridor(corridor)) continue;
    const points = [
      index === 0 ? routePath.origin : routePath.hubs[index - 1],
      index === finalIndex
        ? routePath.destination
        : routePath.hubs[index],
    ];
    const indexes = points.map((station) => stationIndex(station, corridor));
    if (indexes.some((station) => station < 0)) return false;
    stationOrders.set(corridor, [
      ...(stationOrders.get(corridor) ?? []),
      ...indexes,
    ]);
  }

  return [...stationOrders.values()].every((indexes) => {
    const differences = indexes.slice(1).map((station, index) => station - indexes[index]);
    const direction = differences.find((difference) => difference !== 0);
    return (
      Boolean(indexes.length) &&
      (!direction ||
        differences.every(
          (difference) =>
            difference === 0 || Math.sign(difference) === Math.sign(direction)
        ))
    );
  });
}

function routePathMatchesTrip(
  routePath: TripRoutePath | undefined,
  origin: string,
  destination: string
): routePath is TripRoutePath {
  return Boolean(
    routePath &&
      typeof routePath === "object" &&
      typeof routePath.origin === "string" &&
      typeof routePath.destination === "string" &&
      Array.isArray(routePath.corridors) &&
      routePath.corridors.length > 0 &&
      routePath.corridors.every(
        (corridor) => typeof corridor === "string" && isTransferLine(corridor)
      ) &&
      Array.isArray(routePath.hubs) &&
      routePath.hubs.every((hub) => typeof hub === "string") &&
      (routePath.provenance === undefined ||
        routePath.provenance === "confirmed" ||
        routePath.provenance === "inferred") &&
      routePath.origin.trim().toLowerCase() === origin.trim().toLowerCase() &&
      routePath.destination.trim().toLowerCase() ===
        destination.trim().toLowerCase() &&
      routePath.hubs.length === routePath.corridors.length - 1 &&
      routePathHasConnectedHubs(routePath) &&
      routePathHasStationOrder(routePath)
  );
}

function chooseHubSequence(
  origin: string,
  destination: string,
  corridors: RailCorridor[]
): { hubs: InterchangeHub[]; stationDistance: number; walkingMins: number } | null {
  const options = corridors.slice(1).map((corridor, index) =>
    INTERCHANGE_GRAPH.filter(
      (hub) =>
        hub.corridors.includes(corridors[index]) &&
        hub.corridors.includes(corridor) &&
        stationIndex(hub.station, corridors[index]) >= 0 &&
        stationIndex(hub.station, corridor) >= 0
    )
  );
  if (options.some((hubs) => hubs.length === 0)) return null;

  let best:
    | { hubs: InterchangeHub[]; stationDistance: number; walkingMins: number }
    | null = null;
  const selected: InterchangeHub[] = [];

  const consider = () => {
    let stationDistance = 0;
    for (let index = 0; index < corridors.length; index++) {
      const start = index === 0 ? origin : selected[index - 1].station;
      const end =
        index === selected.length ? destination : selected[index].station;
      const startIndex = stationIndex(start, corridors[index]);
      const endIndex = stationIndex(end, corridors[index]);
      if (startIndex < 0 || endIndex < 0) return;
      stationDistance += Math.abs(endIndex - startIndex);
    }
    const walkingMins = selected.reduce(
      (total, hub) => total + hub.transferBufferMins,
      0
    );
    if (
      !best ||
      stationDistance < best.stationDistance ||
      (stationDistance === best.stationDistance &&
        walkingMins < best.walkingMins)
    ) {
      best = { hubs: [...selected], stationDistance, walkingMins };
    }
  };

  const visit = (index: number) => {
    if (index === options.length) {
      consider();
      return;
    }
    for (const hub of options[index]) {
      selected.push(hub);
      visit(index + 1);
      selected.pop();
    }
  };
  visit(0);
  return best;
}

function corridorsAtStation(station: string): RailCorridor[] {
  const normalized = station.trim().toLowerCase();
  if (!normalized) return [];
  return CORRIDOR_STATION_LISTS.filter(
    ([corridor, stations]) =>
      stations.some((candidate) => candidate.toLowerCase() === normalized)
  ).map(([corridor]) => corridor);
}

export function inferTripRoutePath(
  origin: string,
  destination: string
): TripRoutePath | null {
  const originCorridors = corridorsAtStation(origin);
  const destinationCorridors = corridorsAtStation(destination);
  const sharedCorridor = originCorridors.find((corridor) =>
    destinationCorridors.includes(corridor)
  );

  if (sharedCorridor) {
    return {
      origin,
      destination,
      corridors: [sharedCorridor],
      hubs: [],
      provenance: "inferred",
    };
  }
  if (!originCorridors.length || !destinationCorridors.length) return null;

  const candidates = originCorridors.flatMap((fromCorridor) =>
    destinationCorridors
      .map((toCorridor) => resolveCorridorPath(fromCorridor, toCorridor))
      .filter((path) => path.hubs.length > 0)
      .map((path) => ({
        ...path,
        corridors: path.corridors.filter(isRailCorridor),
      }))
      .filter((path) => path.corridors.length === path.hubs.length + 1)
      .map((path) => {
        const hubSequence = chooseHubSequence(
          origin,
          destination,
          path.corridors
        );
        return hubSequence ? { ...path, ...hubSequence } : null;
      })
      .filter(
        (
          path
        ): path is {
          corridors: RailCorridor[];
          hubs: InterchangeHub[];
          stationDistance: number;
          walkingMins: number;
        } => path !== null
      )
  );

  candidates.sort(
    (left, right) =>
      left.hubs.length - right.hubs.length ||
      left.stationDistance - right.stationDistance ||
      left.walkingMins - right.walkingMins
  );
  const selected = candidates[0];
  return selected
    ? {
        origin,
        destination,
        corridors: selected.corridors,
        hubs: selected.hubs.map((hub) => hub.station),
        provenance: "inferred",
      }
    : null;
}

export function analyzeTripTransfers(params: {
  origin: string;
  destination: string;
  routePath?: TripRoutePath;
} & TransferConditions): MultiLegPlan {
  const { origin, destination, routePath } = params;
  if (routePathMatchesTrip(routePath, origin, destination)) {
    return splitCrossCorridorTrip({
      ...params,
      fromCorridor: routePath.corridors[0],
      toCorridor: routePath.corridors[routePath.corridors.length - 1],
      corridorPath: routePath.corridors,
      hubPath: routePath.hubs,
      routeProvenance: routePath.provenance ?? "inferred",
    });
  }

  const inferredPath = inferTripRoutePath(origin, destination);
  if (inferredPath) {
    return splitCrossCorridorTrip({
      ...params,
      fromCorridor: inferredPath.corridors[0],
      toCorridor:
        inferredPath.corridors[inferredPath.corridors.length - 1],
      corridorPath: inferredPath.corridors,
      hubPath: inferredPath.hubs,
      routeProvenance: "inferred",
    });
  }

  const fallbackCorridor = corridorsAtStation(origin)[0] ?? "Central";
  return splitCrossCorridorTrip({
    ...params,
    fromCorridor: fallbackCorridor,
    toCorridor: fallbackCorridor,
    routeProvenance: "inferred",
  });
}
