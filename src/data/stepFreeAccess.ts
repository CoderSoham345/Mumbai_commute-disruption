import { inferTripRoutePath } from '../engine/multiLegAnalyzer';
import type { StepFreeAccessGuidance, StepFreeAccessStatus } from '../types/commute';

interface CuratedAccessRecord {
  status: Exclude<StepFreeAccessStatus, 'unknown'>;
  note: string;
  source: string;
  sourceUrl: string;
  lastVerified: string;
}

const CURATED_ACCESS: Record<string, CuratedAccessRecord> = {
  'csmt': {
    status: 'accessible',
    note: 'Official station information lists differently-abled facilities and accessible lifts.',
    source: 'Mumbai Metro Rail Corporation - CSMT station',
    sourceUrl: 'https://mmrcl.com/station/CSTM',
    lastVerified: '2027-01-01',
  },
  'dadar': {
    status: 'accessible',
    note: 'Official station information lists differently-abled facilities and accessible lifts.',
    source: 'Mumbai Metro Rail Corporation - Dadar station',
    sourceUrl: 'https://mmrcl.com/en/station/DDRM',
    lastVerified: '2027-01-01',
  },
  'ghatkopar': {
    status: 'accessible',
    note: 'Station guidance documents wheelchair access via lifts and ramps.',
    source: 'Mumbai Metro Line 1 station accessibility record',
    sourceUrl: 'https://en.wikipedia.org/wiki/Ghatkopar_metro_station',
    lastVerified: '2027-01-01',
  },
};

function normalizeStationName(station: string): string {
  return station.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function getStepFreeAccessGuidance(
  origin: string,
  destination: string,
): StepFreeAccessGuidance[] {
  const routePath = inferTripRoutePath(origin, destination);
  const stations: Array<{ station: string; role: StepFreeAccessGuidance['role'] }> = [
    { station: origin, role: 'Origin' },
    { station: destination, role: 'Destination' },
  ];

  for (const hub of routePath?.hubs ?? []) {
    stations.push({ station: hub, role: 'Transfer' });
  }

  const unique = new Map<string, StepFreeAccessGuidance>();
  for (const item of stations) {
    const key = normalizeStationName(item.station);
    if (!key || unique.has(key)) continue;

    const curated = CURATED_ACCESS[key];
    unique.set(key, curated
      ? {
          station: item.station,
          role: item.role,
          status: curated.status,
          note: curated.note,
          source: curated.source,
          sourceUrl: curated.sourceUrl,
          lastVerified: curated.lastVerified,
        }
      : {
          station: item.station,
          role: item.role,
          status: 'unknown',
          note: 'No verified step-free access information is available for this station.',
        });
  }

  return [...unique.values()];
}
