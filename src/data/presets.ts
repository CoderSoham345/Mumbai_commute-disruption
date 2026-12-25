import { normalizeClockInput } from '../utils/timeParser';
import type { CommuteModeFilter } from '../types/commute';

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
    return [];
  }
}

function writeCustomPresets(presets: CommutePreset[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function loadAllPresets(): CommutePreset[] {
  return [...DEFAULT_PRESETS, ...readCustomPresets()];
}

export function saveCustomPreset(preset: Omit<CommutePreset, 'id' | 'isCustom'>): CommutePreset[] {
  const trimmedLabel = preset.label.trim();
  if (!trimmedLabel) return loadAllPresets();
  const existing = readCustomPresets();
  const next: CommutePreset = {
    ...preset,
    label: trimmedLabel,
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    isCustom: true,
  };
  writeCustomPresets([...existing, next]);
  return loadAllPresets();
}

export function deleteCustomPreset(id: string): CommutePreset[] {
  const existing = readCustomPresets();
  const filtered = existing.filter(preset => preset.id !== id);
  writeCustomPresets(filtered);
  return loadAllPresets();
}
