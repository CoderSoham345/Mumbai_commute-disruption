import type { TransitRouteLine, WeatherMode } from "../types/commute";

export type RailCorridor = "Central" | "Western" | "Harbour" | "Trans-Harbour";
export type TransferLine = TransitRouteLine;
export type TransferCrowdLevel = "Low" | "Moderate" | "High";

export interface InterchangeHub {
  station: string;
  corridors: TransferLine[];
  transferBufferMins: number;
  notes: string;
}

export interface TransferBufferDetail {
  hub: string;
  fromLine: string;
  toLine: string;
  baseWalkingMins: number;
  crowdAdjustmentMins: number;
  peakAdjustmentMins: number;
  weatherAdjustmentMins: number;
  totalMins: number;
  isSupported: boolean;
}

export const INTERCHANGE_GRAPH: InterchangeHub[] = [
  {
    station: "Dadar",
    corridors: ["Central", "Western"],
    transferBufferMins: 10,
    notes: "Foot overbridge transfer between Central & Western platforms",
  },
  {
    station: "Kurla",
    corridors: ["Central", "Harbour"],
    transferBufferMins: 9,
    notes: "Harbour elevated platform to Central main line concourse",
  },
  {
    station: "Thane",
    corridors: ["Central", "Trans-Harbour"],
    transferBufferMins: 8,
    notes: "Central fast/slow platforms to Trans-Harbour platforms 9/10",
  },
  {
    station: "Andheri",
    corridors: ["Western", "Metro Line 1"],
    transferBufferMins: 7,
    notes: "Western railway platforms to Metro Line 1 interchange",
  },
  {
    station: "Ghatkopar",
    corridors: ["Central", "Metro Line 1"],
    transferBufferMins: 7,
    notes: "Central railway platforms to Metro Line 1 interchange",
  },
  {
    station: "Wadala Road",
    corridors: ["Harbour", "Monorail"],
    transferBufferMins: 8,
    notes: "Harbour railway platforms to Mumbai Monorail interchange",
  },
  {
    station: "Sandhurst Road",
    corridors: ["Central", "Harbour"],
    transferBufferMins: 12,
    notes: "Split-level transfer between elevated Harbour & ground Central tracks",
  },
];

const TRANSFER_LINES = new Set<string>([
  "Central",
  "Western",
  "Harbour",
  "Trans-Harbour",
  "Metro Line 1",
  "Monorail",
]);

export function isTransferLine(
  line: string | null | undefined
): line is TransferLine {
  return Boolean(line && TRANSFER_LINES.has(line));
}

export function findInterchangeHub(
  fromCorridor: TransferLine,
  toCorridor: TransferLine
): InterchangeHub | null {
  if (fromCorridor === toCorridor) return null;

  return (
    INTERCHANGE_GRAPH.find(
      (hub) =>
        hub.corridors.includes(fromCorridor) &&
        hub.corridors.includes(toCorridor)
    ) ?? null
  );
}

function peakAdjustmentFor(departureTime?: string): number {
  if (!departureTime) return 0;
  const value = departureTime.trim();
  const twelveHour = /^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i.exec(value);
  const twentyFourHour = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  let minutes: number | null = null;
  if (twelveHour) {
    minutes =
      ((Number(twelveHour[1]) % 12) +
        (twelveHour[3].toUpperCase() === "PM" ? 12 : 0)) *
        60 +
      Number(twelveHour[2]);
  } else if (twentyFourHour) {
    minutes = Number(twentyFourHour[1]) * 60 + Number(twentyFourHour[2]);
  }
  if (minutes === null) return 0;
  const isMorningPeak = minutes >= 8 * 60 && minutes <= 11 * 60;
  const isEveningPeak = minutes >= 17 * 60 + 30 && minutes <= 21 * 60;
  return isMorningPeak || isEveningPeak ? 2 : 0;
}

export function calculateTransferBuffer(
  hub: string | InterchangeHub | null | undefined,
  fromLine: string | null | undefined,
  toLine: string | null | undefined,
  crowdLevel: TransferCrowdLevel,
  weatherMode: WeatherMode,
  departureTime?: string
): TransferBufferDetail {
  const station = typeof hub === "string" ? hub : hub?.station;
  const knownHub = INTERCHANGE_GRAPH.find(
    (candidate) => candidate.station.toLowerCase() === station?.trim().toLowerCase()
  );
  const supported =
    knownHub !== undefined &&
    isTransferLine(fromLine) &&
    isTransferLine(toLine) &&
    fromLine !== toLine &&
    knownHub.corridors.includes(fromLine) &&
    knownHub.corridors.includes(toLine);

  const baseWalkingMins = supported && knownHub ? knownHub.transferBufferMins : 0;
  const crowdAdjustmentMins =
    supported && crowdLevel === "High" ? 3 : supported && crowdLevel === "Moderate" ? 1 : 0;
  const peakAdjustmentMins = supported ? peakAdjustmentFor(departureTime) : 0;
  const weatherAdjustmentMins =
    supported && weatherMode === "heavy_rain" ? 2 : supported && weatherMode === "light_rain" ? 1 : 0;

  return {
    hub: station?.trim() ?? "",
    fromLine: fromLine ?? "",
    toLine: toLine ?? "",
    baseWalkingMins,
    crowdAdjustmentMins,
    peakAdjustmentMins,
    weatherAdjustmentMins,
    totalMins:
      baseWalkingMins +
      crowdAdjustmentMins +
      peakAdjustmentMins +
      weatherAdjustmentMins,
    isSupported: supported,
  };
}

export function resolveCorridorPath(
  fromCorridor: TransferLine,
  toCorridor: TransferLine
): { corridors: TransferLine[]; hubs: InterchangeHub[] } {
  if (fromCorridor === toCorridor) {
    return { corridors: [fromCorridor], hubs: [] };
  }

  const directHub = findInterchangeHub(fromCorridor, toCorridor);
  if (directHub) {
    return { corridors: [fromCorridor, toCorridor], hubs: [directHub] };
  }

  if (fromCorridor !== "Central" && toCorridor !== "Central") {
    const firstHub = findInterchangeHub(fromCorridor, "Central");
    const secondHub = findInterchangeHub("Central", toCorridor);
    if (firstHub && secondHub) {
      return {
        corridors: [fromCorridor, "Central", toCorridor],
        hubs: [firstHub, secondHub],
      };
    }
  }

  return { corridors: [fromCorridor, toCorridor], hubs: [] };
}
