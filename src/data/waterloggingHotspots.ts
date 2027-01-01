/**
 * Known monsoon waterlogging locations. This is a static, curated list: it does not describe
 * current conditions. Severities are editorial estimates and coordinates are approximate.
 */
export type HotspotSeverity = 'low' | 'moderate' | 'high' | 'critical';

export const SEVERITY_LEVELS: Record<HotspotSeverity, { label: string; multiplier: number; color: string; symbol: string }> = {
  low: { label: 'Low', multiplier: 1.1, color: '#0369A1', symbol: 'L' },
  moderate: { label: 'Moderate', multiplier: 1.2, color: '#A16207', symbol: 'M' },
  high: { label: 'High', multiplier: 1.4, color: '#C2410C', symbol: 'H' },
  critical: { label: 'Critical', multiplier: 1.6, color: '#991B1B', symbol: 'C' },
};

export interface WaterloggingHotspot {
  id: string;
  name: string;
  corridor: 'Central' | 'Western' | 'Harbour';
  latitude: number;
  longitude: number;
  severity: HotspotSeverity;
  description: string;
  /** 'track' slows trains passing through; 'road-access' only affects reaching the listed stations. */
  kind: 'track' | 'road-access';
  /** Track: the station or section covered. Road access: the adjacent stations. */
  stations: string[];
  /** Position on the schematic map: a point between two nodes, plus a nudge to avoid overlaps. */
  anchor?: { from: string; to: string; ratio: number; dx?: number; dy?: number };
  /** Verified alternative rail or BEST bus bypass, only set when documented in the repository. */
  alternateBypass?: string;
}

export const waterloggingHotspots: WaterloggingHotspot[] = [
  { id: 'sion-kurla', name: 'Sion–Kurla', corridor: 'Central', latitude: 19.056, longitude: 72.871, severity: 'critical', kind: 'track', stations: ['Sion', 'Kurla'], description: 'Low-lying track section prone to flooding in heavy rain.', anchor: { from: 'Sion', to: 'Kurla', ratio: 0.5, dx: 34, dy: 8 } },
  { id: 'chunabhatti', name: 'Chunabhatti', corridor: 'Harbour', latitude: 19.0515, longitude: 72.869, severity: 'high', kind: 'track', stations: ['Chunabhatti'], description: 'Harbour line tracks here are vulnerable to waterlogging.', anchor: { from: 'Wadala Road', to: 'Kurla', ratio: 0.75, dx: 30, dy: 30 } },
  { id: 'matunga', name: 'Matunga', corridor: 'Central', latitude: 19.0275, longitude: 72.8501, severity: 'moderate', kind: 'track', stations: ['Matunga'], description: 'Water can collect on the tracks during intense spells.', anchor: { from: 'Matunga', to: 'Sion', ratio: 0, dx: 34, dy: 12 } },
  { id: 'andheri-subway', name: 'Andheri Subway', corridor: 'Western', latitude: 19.123, longitude: 72.845, severity: 'high', kind: 'road-access', stations: ['Andheri'], description: 'Road underpass that floods, disrupting east–west access to Andheri.', anchor: { from: 'Andheri', to: 'Borivali', ratio: 0.12, dx: -26 } },
  { id: 'milan-subway', name: 'Milan Subway', corridor: 'Western', latitude: 19.088, longitude: 72.8423, severity: 'low', kind: 'road-access', stations: ['Santacruz', 'Vile Parle'], description: 'Road underpass affecting access near Santacruz and Vile Parle.', anchor: { from: 'Bandra', to: 'Andheri', ratio: 0.65, dx: -26 } },
];

/** Drops entries that could not be placed or scored, and repeated ids. */
export function usableHotspots(hotspots: WaterloggingHotspot[] = waterloggingHotspots): WaterloggingHotspot[] {
  const seen = new Set<string>();
  return hotspots.filter(spot => {
    const valid = Boolean(spot?.id) && !seen.has(spot.id)
      && Object.hasOwn(SEVERITY_LEVELS, spot.severity)
      && Number.isFinite(spot.latitude) && Math.abs(spot.latitude) <= 90
      && Number.isFinite(spot.longitude) && Math.abs(spot.longitude) <= 180
      && Array.isArray(spot.stations);
    if (valid) seen.add(spot.id);
    return valid;
  });
}
