/**
 * Persisted gesture settings store (F2.3).
 * Stores sensitivity (standard / gloves), showActionButtons, leftHandedMirror,
 * and custom gesture mappings (free for everyone while everything is free; see lib/plan).
 */
import { create } from 'zustand';
import { kv } from '@/lib/kv';
import { hasPro } from '@/lib/plan';
import type { GestureId, SensitivityMode } from './thresholds';
import type { ActionId } from './actions';

const SETTINGS_KEY = 'ridemode.gestureSettings';

export type GestureSettingsData = {
  sensitivity: SensitivityMode;
  showActionButtons: boolean;
  leftHandedMirror: boolean;
  customMappings: Partial<Record<GestureId, ActionId>>;
  isPro: boolean;
};

const DEFAULT_DATA: GestureSettingsData = {
  sensitivity: 'standard',
  showActionButtons: false,
  leftHandedMirror: false,
  customMappings: {},
  isPro: hasPro(),
};

function loadInitial(): GestureSettingsData {
  try {
    const raw = kv.get(SETTINGS_KEY);
    if (!raw) return DEFAULT_DATA;
    const saved = { ...DEFAULT_DATA, ...(JSON.parse(raw) as Partial<GestureSettingsData>) };
    // a value saved before everything became free must not lock re-mapping
    return { ...saved, isPro: saved.isPro || hasPro() };
  } catch {
    return DEFAULT_DATA;
  }
}

function persist(next: GestureSettingsData) {
  try {
    kv.set(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export type GestureSettingsStore = GestureSettingsData & {
  setSensitivity: (s: SensitivityMode) => void;
  setShowActionButtons: (v: boolean) => void;
  setLeftHandedMirror: (v: boolean) => void;
  setCustomMapping: (gesture: GestureId, action: ActionId) => boolean;
  resetMappings: () => void;
  setIsPro: (v: boolean) => void;
};

export const useGestureSettings = create<GestureSettingsStore>((set, get) => ({
  ...loadInitial(),

  setSensitivity(sensitivity) {
    set({ sensitivity });
    const { showActionButtons, leftHandedMirror, customMappings, isPro } = get();
    persist({ sensitivity, showActionButtons, leftHandedMirror, customMappings, isPro });
  },

  setShowActionButtons(showActionButtons) {
    set({ showActionButtons });
    const { sensitivity, leftHandedMirror, customMappings, isPro } = get();
    persist({ sensitivity, showActionButtons, leftHandedMirror, customMappings, isPro });
  },

  setLeftHandedMirror(leftHandedMirror) {
    set({ leftHandedMirror });
    const { sensitivity, showActionButtons, customMappings, isPro } = get();
    persist({ sensitivity, showActionButtons, leftHandedMirror, customMappings, isPro });
  },

  setCustomMapping(gesture, action) {
    if (!get().isPro) return false;
    const customMappings = { ...get().customMappings, [gesture]: action };
    set({ customMappings });
    const { sensitivity, showActionButtons, leftHandedMirror, isPro } = get();
    persist({ sensitivity, showActionButtons, leftHandedMirror, customMappings, isPro });
    return true;
  },

  resetMappings() {
    set({ customMappings: {} });
    const { sensitivity, showActionButtons, leftHandedMirror, isPro } = get();
    persist({ sensitivity, showActionButtons, leftHandedMirror, customMappings: {}, isPro });
  },

  setIsPro(isPro) {
    set({ isPro });
  },
}));

