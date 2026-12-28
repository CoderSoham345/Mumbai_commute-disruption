/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { StationNode, TransitLine, BestBusRoute, CorridorType } from '../types/commute';

const FAST_STOPS = new Set([
  'CSMT', 'Byculla', 'Dadar', 'Kurla', 'Ghatkopar', 'Vikhroli', 'Bhandup', 'Mulund', 'Thane', 'Diva', 'Dombivli', 'Kalyan',
  'Churchgate', 'Mumbai Central', 'Bandra', 'Andheri', 'Borivali', 'Bhayandar', 'Vasai Road', 'Virar',
]);

export interface StationTopologyMeta {
  index: number;
  corridor: CorridorType;
  tracks: ('FAST' | 'SLOW')[];
}

export const CORRIDOR_STATIONS: Record<string, string[]> = {
  'Central Line': [
    'CSMT', 'Masjid', 'Sandhurst Road', 'Byculla', 'Chinchpokli', 'Currey Road', 
    'Parel', 'Dadar', 'Matunga', 'Sion', 'Kurla', 'Vidyavihar', 'Ghatkopar', 
    'Vikhroli', 'Kanjurmarg', 'Bhandup', 'Nahur', 'Mulund', 'Thane', 'Kalva', 
    'Mumbra', 'Diva', 'Dombivli', 'Kalyan'
  ],
  'Western Line': [
    'Churchgate', 'Marine Lines', 'Charni Road', 'Grant Road', 'Mumbai Central', 
    'Mahalaxmi', 'Lower Parel', 'Prabhadevi', 'Dadar', 'Matunga Road', 'Mahim', 
    'Bandra', 'Khar Road', 'Santacruz', 'Vile Parle', 'Andheri', 'Jogeshwari', 
    'Goregaon', 'Malad', 'Kandivali', 'Borivali', 'Dahisar', 'Mira Road', 
    'Bhayandar', 'Vasai Road', 'Virar'
  ],
  'Harbour Line': [
    'CSMT', 'Masjid', 'Sandhurst Road', 'Dockyard Road', 'Reay Road', 'Cotton Green', 
    'Sewri', 'Wadala Road', 'GTB Nagar', 'Chunabhatti', 'Kurla', 'Tilak Nagar', 
    'Chembur', 'Govandi', 'Mankhurd', 'Vashi', 'Sanpada', 'Juinagar', 'Nerul', 
    'Seawoods-Darave', 'Belapur CBD', 'Kharghar', 'Mansarovar', 'Khandeshwar', 'Panvel'
  ],
  'BEST Bus Hubs & Corridors': [
    'Bhandup Station (W)', 'Powai IIT Main Gate', 'Kurla Depot', 'Sion Circle', 
    'Bandra Station (W) Depot', 'Andheri Station (E) Agarkar Chowk', 'Worli Depot', 'Colaba Bus Station'
  ]
};

export const STATION_TOPOLOGY: Record<string, StationTopologyMeta> = {};
for (const [lineName, stations] of Object.entries(CORRIDOR_STATIONS)) {
  const corridor: CorridorType = lineName.startsWith('Central')
    ? 'Central'
    : lineName.startsWith('Western')
      ? 'Western'
      : lineName.startsWith('Harbour')
        ? 'Harbour'
        : 'BEST';
  stations.forEach((station, index) => {
    const key = `${corridor}:${station.toLowerCase()}`;
    STATION_TOPOLOGY[key] = {
      index,
      corridor,
      tracks: FAST_STOPS.has(station) ? ['FAST', 'SLOW'] : ['SLOW'],
    };
  });
}

export const SCHEMATIC_NODES: StationNode[] = [
  // Central Line (Blue)
  { id: 'CSMT', name: 'CSMT', corridors: ['Central', 'Harbour'], x: 150, y: 750, isTransfer: true },
  { id: 'Byculla', name: 'Byculla', corridors: ['Central'], x: 200, y: 660 },
  { id: 'Dadar', name: 'Dadar', corridors: ['Central', 'Western'], x: 300, y: 500, isTransfer: true },
  { id: 'Matunga', name: 'Matunga', corridors: ['Central'], x: 330, y: 450 },
  { id: 'Sion', name: 'Sion', corridors: ['Central', 'BEST'], x: 370, y: 390, isTransfer: true },
  { id: 'Kurla', name: 'Kurla', corridors: ['Central', 'Harbour', 'BEST'], x: 430, y: 330, isTransfer: true },
  { id: 'Ghatkopar', name: 'Ghatkopar', corridors: ['Central', 'BEST'], x: 500, y: 270 },
  { id: 'Vikhroli', name: 'Vikhroli', corridors: ['Central', 'BEST'], x: 560, y: 220 },
  { id: 'Kanjurmarg', name: 'Kanjurmarg', corridors: ['Central', 'BEST'], x: 600, y: 190 },
  { id: 'Bhandup', name: 'Bhandup', corridors: ['Central', 'BEST'], x: 630, y: 170, isTransfer: true },
  { id: 'Mulund', name: 'Mulund', corridors: ['Central'], x: 690, y: 130 },
  { id: 'Thane', name: 'Thane', corridors: ['Central', 'Trans-Harbour'], x: 760, y: 90, isTransfer: true },
  { id: 'Kalyan', name: 'Kalyan', corridors: ['Central'], x: 880, y: 60 },

  // Western Line (Red/Pink)
  { id: 'Churchgate', name: 'Churchgate', corridors: ['Western'], x: 100, y: 720 },
  { id: 'Mumbai Central', name: 'Mumbai Central', corridors: ['Western'], x: 160, y: 610 },
  { id: 'Bandra', name: 'Bandra', corridors: ['Western', 'BEST'], x: 250, y: 380, isTransfer: true },
  { id: 'Andheri', name: 'Andheri', corridors: ['Western', 'BEST'], x: 380, y: 240 },
  { id: 'Borivali', name: 'Borivali', corridors: ['Western'], x: 520, y: 120 },
  { id: 'Virar', name: 'Virar', corridors: ['Western'], x: 640, y: 50 },

  // Harbour Line (Teal)
  { id: 'Wadala Road', name: 'Wadala Road', corridors: ['Harbour'], x: 320, y: 600 },
  { id: 'Chembur', name: 'Chembur', corridors: ['Harbour'], x: 480, y: 460 },
  { id: 'Mankhurd', name: 'Mankhurd', corridors: ['Harbour'], x: 580, y: 520 },
  { id: 'Vashi', name: 'Vashi', corridors: ['Harbour', 'Trans-Harbour'], x: 700, y: 560, isTransfer: true },
  { id: 'Panvel', name: 'Panvel', corridors: ['Harbour'], x: 850, y: 650 },

  // Trans-Harbour
  { id: 'Airoli', name: 'Airoli', corridors: ['Trans-Harbour'], x: 780, y: 160 },

  // BEST Bus Hubs (Amber)
  { id: 'Sion Circle', name: 'Sion Circle', corridors: ['BEST'], x: 390, y: 360 },
  { id: 'Kurla Depot', name: 'Kurla Depot', corridors: ['BEST'], x: 450, y: 300 },
  { id: 'Bandra Station (W) Depot', name: 'Bandra Station (W) Depot', corridors: ['BEST'], x: 220, y: 350 },
  { id: 'Powai IIT Main Gate', name: 'Powai IIT Main Gate', corridors: ['BEST'], x: 590, y: 180 },
  { id: 'Bhandup Station (W)', name: 'Bhandup Station (W)', corridors: ['BEST'], x: 650, y: 190 },
  { id: 'Hiranandani', name: 'Hiranandani', corridors: ['BEST'], x: 585, y: 245 },
  { id: 'Dharavi', name: 'Dharavi', corridors: ['BEST'], x: 305, y: 435 },
  { id: 'BKC', name: 'BKC', corridors: ['BEST'], x: 275, y: 300 },
  { id: 'Santacruz', name: 'Santacruz', corridors: ['BEST'], x: 320, y: 300 },
  { id: 'Andheri Station (E) Agarkar Chowk', name: 'Andheri Station (E) Agarkar Chowk', corridors: ['BEST'], x: 400, y: 225 },
];

const stationsByKey = new Map<string, StationNode>();
for (const node of SCHEMATIC_NODES) {
  for (const key of [node.name.toLowerCase(), node.id.toLowerCase()]) {
    // Keep the first match when a name and an ID share a key.
    if (!stationsByKey.has(key)) stationsByKey.set(key, node);
  }
}

export function getNodeCoord(name: string) {
  const node = stationsByKey.get(name.toLowerCase());
  return node ? { x: node.x, y: node.y } : { x: 500, y: 400 };
}

export const CORRIDOR_LINES: TransitLine[] = [
  {
    name: 'Central',
    color: '#2563EB',
    nodes: ['CSMT', 'Byculla', 'Dadar', 'Matunga', 'Sion', 'Kurla', 'Ghatkopar', 'Vikhroli', 'Kanjurmarg', 'Bhandup', 'Mulund', 'Thane', 'Kalyan']
  },
  {
    name: 'Western',
    color: '#DC2626',
    nodes: ['Churchgate', 'Mumbai Central', 'Dadar', 'Bandra', 'Andheri', 'Borivali', 'Virar']
  },
  {
    name: 'Harbour',
    color: '#0D9488',
    nodes: ['CSMT', 'Wadala Road', 'Kurla', 'Chembur', 'Mankhurd', 'Vashi', 'Panvel']
  },
  {
    name: 'Trans-Harbour',
    color: '#7C3AED',
    nodes: ['Thane', 'Airoli', 'Vashi']
  },
  {
    name: 'BEST',
    color: '#D97706',
    nodes: ['Bhandup Station (W)', 'Kanjurmarg', 'Powai IIT Main Gate', 'Hiranandani']
  }
];

/**
 * BEST feeder routes with their current service type and status.
 *
 * NOTE: serviceType / status / servedStops / diversion are ILLUSTRATIVE SAMPLE DATA used to exercise
 * the recommender and UI; they do not describe real BEST route closures or detours.
 * - serviceType: 'AC' (A-xxx conversion), 'NON-AC' (regular) or 'LIMITED' (Ltd, limited-stop).
 * - status: 'ACTIVE', 'CURTAILED' (terminus shortened, see servedStops) or 'DIVERTED' (see diversion).
 */
export const BEST_BUS_ROUTES: BestBusRoute[] = [
  {
    routeNo: '398 Ltd', name: 'Bhandup Station W to Powai IIT', stops: ['Bhandup Station (W)', 'Kanjurmarg', 'Powai IIT Main Gate', 'Hiranandani'], durationMins: 35, frequency: 'Every 12 mins',
    serviceType: 'LIMITED', status: 'DIVERTED', diversion: { reason: 'Road repair work', via: 'JVLR / Powai' },
  },
  {
    routeNo: '496 Ltd', name: 'Bhandup to Sion Circle via LBS Marg', stops: ['Bhandup', 'Ghatkopar', 'Kurla', 'Sion Circle'], durationMins: 50, frequency: 'Every 15 mins',
    serviceType: 'LIMITED', status: 'CURTAILED', servedStops: ['Bhandup', 'Ghatkopar', 'Kurla'],
  },
  {
    routeNo: '311', name: 'Kurla Depot to Bandra Station W', stops: ['Kurla Depot', 'Sion', 'Dharavi', 'Bandra Station (W) Depot'], durationMins: 40, frequency: 'Every 10 mins',
    serviceType: 'NON-AC', status: 'ACTIVE',
  },
  {
    routeNo: '321', name: 'Kurla Depot to BKC & Bandra', stops: ['Kurla Depot', 'BKC', 'Bandra Station (W) Depot'], durationMins: 30, frequency: 'Every 12 mins',
    serviceType: 'NON-AC', status: 'DIVERTED', diversion: { reason: 'Metro construction detour', via: 'Kalanagar Junction' },
  },
  {
    routeNo: 'A-422', name: 'Bandra to Andheri Station E', stops: ['Bandra', 'Santacruz', 'Andheri Station (E) Agarkar Chowk'], durationMins: 45, frequency: 'Every 15 mins',
    serviceType: 'AC', status: 'ACTIVE',
  },
];
export const BEST_ROUTE_PATHS = BEST_BUS_ROUTES.map(route => route.stops);

export const SUNDAY_MEGA_BLOCK_PACK = `[Central Line] Mega block between Matunga and Mulund from 11:05 AM to 03:55 PM on Up and Down fast lines. All fast trains diverted to slow lines. Expect 20-25 min delays.
---
[Western Line] Jumbo block between Goregaon and Borivali on Down slow line from 10:35 AM to 03:35 PM. Fast trains running 10 mins late.
---
[Harbour Line] CSMT - Mankhurd up and down lines block from 11:10 AM to 04:10 PM. Special services running between Panvel and Kurla only.
---
[BEST] Route 398 Ltd diverted via JVLR / Powai due to road repair work from 10:00 AM to 04:00 PM.`;

export const WEEKDAY_PEAK_PACK = `[Central Line] Signal failure near Vikhroli station on Down slow line causing bunching of 15-20 minutes during morning rush (08:15 AM to 10:00 AM).
---
[Western Line] Heavy waterlogging near Bandra subway due to overnight unseasonal showers; slow and fast trains running 15 mins behind schedule (07:30 AM to 11:00 AM).
---
[Harbour Line] Technical snag in trans-harbour local near Nerul; trains held up for 12 minutes (08:45 AM to 09:30 AM).
---
[BEST] Kurla Depot bottleneck and heavy traffic jam near Phoenix Kurla blocking bus route 311 (08:00 AM to 10:30 AM).`;
