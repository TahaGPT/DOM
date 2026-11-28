/**
 * Crash detection settings & remote kill-switch (F3.1).
 *
 * Persisted in `kv` and synced with `user_safety_settings` / `app_config`
 * when online. Free for all riders (safety rule #1).
 */
import { create } from 'zustand';
import type { CrashSensitivity } from '@dom/engine/crash';
import { kv } from '@/lib/kv';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';

const SETTINGS_KEY = 'safety.crashSettings';

export type CrashSettingsData = {
  enabled: boolean;
  sensitivity: CrashSensitivity;
  helpImproveCrash: boolean;
  remoteKillSwitch: boolean;
};

const DEFAULTS: CrashSettingsData = {
  enabled: true,
  sensitivity: 'medium',
  helpImproveCrash: false,
  remoteKillSwitch: false,
};

function loadInitial(): CrashSettingsData {
  try {
    const raw = kv.get(SETTINGS_KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<CrashSettingsData>) };
  } catch {
    return DEFAULTS;
  }
}

function persist(data: CrashSettingsData) {
  try {
    kv.set(SETTINGS_KEY, JSON.stringify(data));
  } catch {
    // ignore storage failures
  }
}

export type CrashSettingsStore = CrashSettingsData & {
  setEnabled: (enabled: boolean) => void;
  setSensitivity: (sensitivity: CrashSensitivity) => void;
  setHelpImproveCrash: (consent: boolean) => void;
  syncRemoteConfig: () => Promise<void>;
  effectiveEnabled: () => boolean;
};

export const useCrashSettings = create<CrashSettingsStore>((set, get) => ({
  ...loadInitial(),

  setEnabled(enabled) {
    set({ enabled });
    persist({ ...get(), enabled });
  },

  setSensitivity(sensitivity) {
    set({ sensitivity });
    persist({ ...get(), sensitivity });
  },

  setHelpImproveCrash(helpImproveCrash) {
    set({ helpImproveCrash });
    persist({ ...get(), helpImproveCrash });
  },

  effectiveEnabled() {
    const s = get();
    return s.enabled && !s.remoteKillSwitch;
  },

  async syncRemoteConfig() {
    if (!isSupabaseConfigured()) return;
    try {
      const sb = getSupabase();
      const { data } = await sb
        .from('app_config')
        .select('key, value')
        .in('key', ['crash_detection_disabled', 'crash_sensitivity_override']);
      if (!data) return;

      for (const row of data as { key: string; value: unknown }[]) {
        if (row.key === 'crash_detection_disabled' && typeof row.value === 'boolean') {
          set({ remoteKillSwitch: row.value });
        }
        if (
          row.key === 'crash_sensitivity_override' &&
          (row.value === 'low' || row.value === 'medium' || row.value === 'high')
        ) {
          set({ sensitivity: row.value });
        }
      }
    } catch {
      // fail soft offline
    }
  },
}));

