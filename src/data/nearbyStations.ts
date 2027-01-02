/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type NearbyHopMode = 'Walk' | 'Walk/Auto' | 'Auto/BEST' | 'Metro Line 1';

export interface NearbyStationOption {
  /** Canonical station name matching `CORRIDOR_STATIONS`. */
  station: string;
  /** Primary alternate line or corridor served by this station. */
  line: 'Central' | 'Western' | 'Harbour' | 'Metro Line 1';
  /** Typical short hop from the disrupted hub. */
  hopMode: NearbyHopMode;
  /** Approximate road/walking distance in km (editorial estimate). */
  approxKm: number;
}

/**
 * Curated parallel / nearby station options for major Mumbai rail hubs when a hub
 * is blocked or critically waterlogged. Keys are lowercase canonical station names.
 */
export const NEARBY_STATIONS_MAP: Readonly<Record<string, readonly NearbyStationOption[]>> = {
  kurla: [
    { station: 'Vidyavihar', line: 'Central', hopMode: 'Walk/Auto', approxKm: 1.8 },
    { station: 'Ghatkopar', line: 'Metro Line 1', hopMode: 'Auto/BEST', approxKm: 3.0 },
    { station: 'Chunabhatti', line: 'Harbour', hopMode: 'Walk/Auto', approxKm: 1.6 },
    { station: 'Tilak Nagar', line: 'Harbour', hopMode: 'Walk/Auto', approxKm: 1.4 },
  ],
  sion: [
    { station: 'Matunga', line: 'Central', hopMode: 'Walk/Auto', approxKm: 1.8 },
    { station: 'GTB Nagar', line: 'Harbour', hopMode: 'Auto/BEST', approxKm: 1.7 },
    { station: 'Chunabhatti', line: 'Harbour', hopMode: 'Walk/Auto', approxKm: 2.0 },
    { station: 'Dadar', line: 'Western', hopMode: 'Auto/BEST', approxKm: 3.2 },
  ],
  dadar: [
    { station: 'Prabhadevi', line: 'Western', hopMode: 'Walk', approxKm: 1.2 },
    { station: 'Parel', line: 'Central', hopMode: 'Walk', approxKm: 1.4 },
    { station: 'Matunga', line: 'Central', hopMode: 'Walk', approxKm: 1.6 },
    { station: 'Matunga Road', line: 'Western', hopMode: 'Walk', approxKm: 1.5 },
  ],
  andheri: [
    { station: 'Vile Parle', line: 'Western', hopMode: 'Auto/BEST', approxKm: 2.2 },
    { station: 'Jogeshwari', line: 'Western', hopMode: 'Auto/BEST', approxKm: 2.4 },
    { station: 'Ghatkopar', line: 'Metro Line 1', hopMode: 'Metro Line 1', approxKm: 11.0 },
  ],
  bandra: [
    { station: 'Khar Road', line: 'Western', hopMode: 'Walk/Auto', approxKm: 1.4 },
    { station: 'Mahim', line: 'Western', hopMode: 'Walk/Auto', approxKm: 1.8 },
    { station: 'Kurla', line: 'Harbour', hopMode: 'Auto/BEST', approxKm: 5.5 },
  ],
  ghatkopar: [
    { station: 'Vidyavihar', line: 'Central', hopMode: 'Walk/Auto', approxKm: 1.7 },
    { station: 'Vikhroli', line: 'Central', hopMode: 'Auto/BEST', approxKm: 3.0 },
    { station: 'Chembur', line: 'Harbour', hopMode: 'Auto/BEST', approxKm: 4.2 },
  ],
  thane: [
    { station: 'Mulund', line: 'Central', hopMode: 'Auto/BEST', approxKm: 2.8 },
    { station: 'Kalva', line: 'Central', hopMode: 'Auto/BEST', approxKm: 2.4 },
  ],
  chunabhatti: [
    { station: 'GTB Nagar', line: 'Harbour', hopMode: 'Walk/Auto', approxKm: 1.8 },
    { station: 'Tilak Nagar', line: 'Harbour', hopMode: 'Auto/BEST', approxKm: 2.1 },
    { station: 'Sion', line: 'Central', hopMode: 'Walk/Auto', approxKm: 2.0 },
  ],
  matunga: [
    { station: 'Matunga Road', line: 'Western', hopMode: 'Walk/Auto', approxKm: 1.2 },
    { station: 'Dadar', line: 'Central', hopMode: 'Walk', approxKm: 1.6 },
    { station: 'Sion', line: 'Central', hopMode: 'Walk/Auto', approxKm: 1.8 },
  ],
  santacruz: [
    { station: 'Khar Road', line: 'Western', hopMode: 'Walk/Auto', approxKm: 1.5 },
    { station: 'Vile Parle', line: 'Western', hopMode: 'Walk/Auto', approxKm: 1.8 },
  ],
  'vile parle': [
    { station: 'Santacruz', line: 'Western', hopMode: 'Walk/Auto', approxKm: 1.8 },
    { station: 'Andheri', line: 'Western', hopMode: 'Auto/BEST', approxKm: 2.2 },
  ],
  csmt: [
    { station: 'Churchgate', line: 'Western', hopMode: 'Walk/Auto', approxKm: 1.9 },
    { station: 'Masjid', line: 'Central', hopMode: 'Walk', approxKm: 1.1 },
  ],
  churchgate: [
    { station: 'CSMT', line: 'Central', hopMode: 'Walk/Auto', approxKm: 1.9 },
    { station: 'Marine Lines', line: 'Western', hopMode: 'Walk', approxKm: 1.0 },
  ],
};
