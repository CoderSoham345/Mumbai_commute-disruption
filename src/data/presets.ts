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

function readCustomPresets(): CommutePreset[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CommutePreset =>
        Boolean(item && typeof item.id === 'string' && typeof item.label === 'string' && typeof item.origin === 'string' && typeof item.destination === 'string')
    ).map(item => ({ ...item, isCustom: true }));
  } catch {
    return [];
  }
}

function writeCustomPresets(presets: CommutePreset[]): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
    return true;
  } catch {
    // Storage may fail because of quota or private-mode restrictions.
    return false;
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
export function deleteCustomPreset(
  id: string
): { presets: CommutePreset[]; success: boolean } {
  const existing = readCustomPresets();
  const filtered = existing.filter((preset) => preset.id !== id);

  if (filtered.length === existing.length) {
    return {
      presets: loadAllPresets(),
      success: false,
    };
  }

  const success = writeCustomPresets(filtered);

  return {
    presets: loadAllPresets(),
    success,
  };
}