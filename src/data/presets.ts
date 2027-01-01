import { normalizeClockInput } from '../utils/timeParser';
import type { CommuteModeFilter } from '../types/commute';
import { normalizeClockInput } from '../utils/timeParser';

export interface CommutePreset {
  id: string;
  label: string;
  origin: string;
  destination: string;
  travelTime: string;
  bufferMinutes: number;
  modeFilter: CommuteModeFilter;
  isCustom?: boolean;
}

const STORAGE_KEY = 'aura_custom_commute_presets_v1';

/** Maximum number of user-saved trips. Default presets do not count. */
export const MAX_SAVED_TRIPS = 5;

const MODE_FILTERS: readonly CommuteModeFilter[] = ['All', 'Train', 'BEST'];

export const DEFAULT_PRESETS: CommutePreset[] = [
  {
    id: 'default-sunday-mega-block',
    label: 'Sunday Mega-Block Test: Bhandup → CSMT',
    origin: 'Bhandup',
    destination: 'CSMT',
    travelTime: '12:30 PM',
    bufferMinutes: 30,
    modeFilter: 'All',
    isCustom: false,
  },
  {
    id: 'default-morning-rush',
    label: 'Morning Rush Peak: Bhandup → CSMT',
    origin: 'Bhandup',
    destination: 'CSMT',
    travelTime: '08:45 AM',
    bufferMinutes: 30,
    modeFilter: 'All',
    isCustom: false,
  },
  {
    id: 'default-best-feeder',
    label: 'BEST Feeder Commute: Bhandup (W) → Powai IIT',
    origin: 'Bhandup Station (W)',
    destination: 'Powai IIT Main Gate',
    travelTime: '09:00 AM',
    bufferMinutes: 30,
    modeFilter: 'BEST',
    isCustom: false,
  },
];

 fix/58-safe-storage
function isPreset(value: unknown): value is CommutePreset {
  if (!value || typeof value !== 'object') return false;
  const p = value as Partial<CommutePreset>;
  return [p.id, p.label, p.origin, p.destination].every(s => typeof s === 'string' && s.trim().length > 0)
    && typeof p.travelTime === 'string' && normalizeClockInput(p.travelTime) !== null
    && typeof p.bufferMinutes === 'number' && Number.isInteger(p.bufferMinutes)
    && p.bufferMinutes >= 0 && p.bufferMinutes <= 240
    && (p.modeFilter === 'All' || p.modeFilter === 'Train' || p.modeFilter === 'BEST');
}

function readCustomPresets(): CommutePreset[] {
  if (typeof window === 'undefined') return [];
  try {
    const storage = window.localStorage;
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null) return [];

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      storage.removeItem(STORAGE_KEY);
      return [];
    }
    if (!Array.isArray(parsed)) {
      storage.removeItem(STORAGE_KEY);
      return [];
    }
    const valid = parsed.filter(isPreset).map(item => ({
      ...item, travelTime: normalizeClockInput(item.travelTime)!, isCustom: true,
    }));
    // Salvage usable entries in partially corrupted lists.
    if (valid.length !== parsed.length) {
      if (valid.length) writeCustomPresets(valid);
      else storage.removeItem(STORAGE_KEY);
    }
    return valid;
  } catch {
    // Access to storage itself may be blocked by browser policy.

let hasWarned = false;

function warnOnce(reason: string): void {
  // `env` is undefined outside Vite (e.g. tests), which counts as development.
  if (hasWarned || !(import.meta.env?.DEV ?? true)) return;
  hasWarned = true;
  console.warn(`[saved-trips] ${reason}`);
}

/** Test helper: re-arms the one-time warning. */
export function resetSavedTripsWarning(): void {
  hasWarned = false;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

function sanitizeTrip(value: unknown): CommutePreset | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Record<string, unknown>;
  const id = text(item.id);
  const label = text(item.label);
  const origin = text(item.origin);
  const destination = text(item.destination);
  const travelTime = normalizeClockInput(item.travelTime as string);
  const { bufferMinutes, modeFilter } = item;

  if (!id || !label || !origin || !destination || !travelTime) return null;
  if (typeof bufferMinutes !== 'number' || !Number.isFinite(bufferMinutes) || bufferMinutes < 0) return null;
  if (!MODE_FILTERS.includes(modeFilter as CommuteModeFilter)) return null;

  // Build a fresh object so unknown legacy fields are not carried over.
  return {
    id,
    label,
    origin,
    destination,
    travelTime,
    bufferMinutes,
    modeFilter: modeFilter as CommuteModeFilter,
    isCustom: true,
  };
}

const routeKey = (trip: CommutePreset): string =>
  JSON.stringify([trip.origin.toLowerCase(), trip.destination.toLowerCase(), trip.travelTime, trip.modeFilter]);

/** Keeps the newest copy of each route and at most MAX_SAVED_TRIPS, oldest first. */
function dedupeAndCap(trips: CommutePreset[]): CommutePreset[] {
  const ids = new Set<string>();
  const routes = new Set<string>();
  const kept: CommutePreset[] = [];
  for (let i = trips.length - 1; i >= 0 && kept.length < MAX_SAVED_TRIPS; i--) {
    const trip = trips[i];
    if (ids.has(trip.id) || routes.has(routeKey(trip))) continue;
    ids.add(trip.id);
    routes.add(routeKey(trip));
    kept.push(trip);
  }
  return kept.reverse();
}

/** Reads user-saved trips from storage. Never throws. */
export function loadSavedTrips(): CommutePreset[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      warnOnce('Stored data is not a list. Showing default presets.');
      return [];
    }
    const valid = parsed.map(sanitizeTrip).filter((trip): trip is CommutePreset => trip !== null);
    const trips = dedupeAndCap(valid);
    if (trips.length < parsed.length) {
      warnOnce(`Ignored ${parsed.length - trips.length} invalid, duplicate or excess saved trip(s).`);
    }
    return trips;
  } catch {
    warnOnce('Could not read saved trips. Showing default presets.');
 main
    return [];
  }
}

function writeCustomPresets(presets: CommutePreset[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function loadAllPresets(): CommutePreset[] {
  return [...DEFAULT_PRESETS, ...loadSavedTrips()];
}

export function saveCustomPreset(preset: Omit<CommutePreset, 'id' | 'isCustom'>): CommutePreset[] {
  const trimmedLabel = preset.label.trim();
  if (!trimmedLabel) return loadAllPresets();
  const existing = loadSavedTrips();
  const next: CommutePreset = {
    ...preset,
    label: trimmedLabel,
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    isCustom: true,
  };
  writeCustomPresets(dedupeAndCap([...existing, next]));
  return loadAllPresets();
}

export function deleteCustomPreset(id: string): CommutePreset[] {
  const existing = loadSavedTrips();
  const filtered = existing.filter(preset => preset.id !== id);
  writeCustomPresets(filtered);
  return loadAllPresets();
}