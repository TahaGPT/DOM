/**
 * Voice settings store (F2.4).
 * Persisted in kv: enabled, language, rate, announcePanelNames, gapAlertScope.
 */
import { create } from 'zustand';
import { kv } from '@/lib/kv';

const VOICE_SETTINGS_KEY = 'voice.settings';

export type GapAlertScope = 'me' | 'leadSweep' | 'everyone';

export type VoiceSettingsData = {
  enabled: boolean;
  language: 'en' | 'ur';
  rate: number;
  announcePanelNames: boolean;
  gapAlertScope: GapAlertScope;
};

const DEFAULT_DATA: VoiceSettingsData = {
  enabled: true,
  language: 'en',
  rate: 1.0,
  announcePanelNames: false,
  gapAlertScope: 'leadSweep',
};

function loadInitial(): VoiceSettingsData {
  try {
    const raw = kv.get(VOICE_SETTINGS_KEY);
    if (!raw) return DEFAULT_DATA;
    return { ...DEFAULT_DATA, ...(JSON.parse(raw) as Partial<VoiceSettingsData>) };
  } catch {
    return DEFAULT_DATA;
  }
}

function persist(next: VoiceSettingsData) {
  try {
    kv.set(VOICE_SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export type VoiceSettingsStore = VoiceSettingsData & {
  setEnabled: (v: boolean) => void;
  setLanguage: (lang: 'en' | 'ur') => void;
  setRate: (rate: number) => void;
  setAnnouncePanelNames: (v: boolean) => void;
  setGapAlertScope: (scope: GapAlertScope) => void;
};

export const useVoiceSettings = create<VoiceSettingsStore>((set, get) => ({
  ...loadInitial(),

  setEnabled(enabled) {
    set({ enabled });
    const { language, rate, announcePanelNames, gapAlertScope } = get();
    persist({ enabled, language, rate, announcePanelNames, gapAlertScope });
  },

  setLanguage(language) {
    set({ language });
    const { enabled, rate, announcePanelNames, gapAlertScope } = get();
    persist({ enabled, language, rate, announcePanelNames, gapAlertScope });
  },

  setRate(rate) {
    const clamped = Math.max(0.7, Math.min(1.4, rate));
    set({ rate: clamped });
    const { enabled, language, announcePanelNames, gapAlertScope } = get();
    persist({ enabled, language, rate: clamped, announcePanelNames, gapAlertScope });
  },

  setAnnouncePanelNames(announcePanelNames) {
    set({ announcePanelNames });
    const { enabled, language, rate, gapAlertScope } = get();
    persist({ enabled, language, rate, announcePanelNames, gapAlertScope });
  },

  setGapAlertScope(gapAlertScope) {
    set({ gapAlertScope });
    const { enabled, language, rate, announcePanelNames } = get();
    persist({ enabled, language, rate, announcePanelNames, gapAlertScope });
  },
}));

