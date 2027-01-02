import { CORRIDOR_STATIONS } from '../data/mumbaiTransitData';

const KM_PER_STATION = 2.2; // approximate average inter-station distance on Mumbai suburban

function normalize(name: string): string {
  return name.trim().toLowerCase();
}

export function estimateCorridorDistanceKm(origin: string, destination: string): number | null {
  const o = normalize(origin);
  const d = normalize(destination);
  if (!o || !d) return null;
  if (o === d) return 0;

  for (const stations of Object.values(CORRIDOR_STATIONS)) {
    const list = stations as readonly string[];
    const oi = list.findIndex((s) => normalize(s) === o);
    const di = list.findIndex((s) => normalize(s) === d);
    if (oi !== -1 && di !== -1) {
      return Math.abs(di - oi) * KM_PER_STATION;
    }
  }

  // Cross-corridor fallback: use flattened station positions with a dampener.
  const all = Object.values(CORRIDOR_STATIONS).flat() as string[];
  const oi = all.findIndex((s) => normalize(s) === o);
  const di = all.findIndex((s) => normalize(s) === d);
  if (oi !== -1 && di !== -1) {
    return Math.abs(di - oi) * KM_PER_STATION * 0.6;
  }

  return null;
}

type Slab = { maxKm: number; value: number };

function pickSlab(km: number, slabs: Slab[]): number {
  for (const slab of slabs) {
    if (km <= slab.maxKm) return slab.value;
  }
  return slabs[slabs.length - 1].value;
}

// Approximate Mumbai suburban single-journey fare slabs (INR). Indicative only.
const SECOND_CLASS: Slab[] = [
  { maxKm: 10, value: 5 },
  { maxKm: 20, value: 10 },
  { maxKm: 30, value: 15 },
  { maxKm: 40, value: 20 },
  { maxKm: 50, value: 25 },
  { maxKm: Infinity, value: 30 },
];

const FIRST_CLASS: Slab[] = [
  { maxKm: 10, value: 50 },
  { maxKm: 20, value: 70 },
  { maxKm: 30, value: 105 },
  { maxKm: 40, value: 135 },
  { maxKm: 50, value: 150 },
  { maxKm: Infinity, value: 185 },
];

const AC_LOCAL: Slab[] = [
  { maxKm: 10, value: 35 },
  { maxKm: 20, value: 60 },
  { maxKm: 30, value: 85 },
  { maxKm: 40, value: 110 },
  { maxKm: 50, value: 130 },
  { maxKm: Infinity, value: 165 },
];

const BEST_BUS: Slab[] = [
  { maxKm: 5, value: 5 },
  { maxKm: 10, value: 10 },
  { maxKm: 15, value: 15 },
  { maxKm: Infinity, value: 20 },
];

const MONTHLY_SECOND: Slab[] = [
  { maxKm: 10, value: 150 },
  { maxKm: 20, value: 300 },
  { maxKm: 30, value: 450 },
  { maxKm: 40, value: 600 },
  { maxKm: 50, value: 750 },
  { maxKm: Infinity, value: 900 },
];

const MONTHLY_FIRST: Slab[] = [
  { maxKm: 10, value: 500 },
  { maxKm: 20, value: 800 },
  { maxKm: 30, value: 1200 },
  { maxKm: 40, value: 1500 },
  { maxKm: 50, value: 1800 },
  { maxKm: Infinity, value: 2100 },
];

export interface FareEstimate {
  distanceKm: number | null;
  distanceLabel: string;
  secondClass: number;
  firstClass: number;
  acLocal: number;
  bestBus: number;
  monthlySecondClass: number;
  monthlyFirstClass: number;
}

export function estimateFares(origin: string, destination: string): FareEstimate {
  const distanceKm = estimateCorridorDistanceKm(origin, destination);
  const km = distanceKm ?? 15; // fallback mid-range slab when stations are unknown
  const rounded = distanceKm === null ? null : Math.round(distanceKm);
  return {
    distanceKm: rounded,
    distanceLabel: rounded === null ? 'distance unavailable' : `~${rounded} km`,
    secondClass: pickSlab(km, SECOND_CLASS),
    firstClass: pickSlab(km, FIRST_CLASS),
    acLocal: pickSlab(km, AC_LOCAL),
    bestBus: pickSlab(km, BEST_BUS),
    monthlySecondClass: pickSlab(km, MONTHLY_SECOND),
    monthlyFirstClass: pickSlab(km, MONTHLY_FIRST),
  };
}
