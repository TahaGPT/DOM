/**
 * Emergency number resolver & settings store (F3.4).
 *
 * Resolution order (non-prod guard ALWAYS wins):
 *   1. `env !== 'prod'` -> TEST_EMERGENCY_NUMBER (cannot be bypassed)
 *   2. User custom number (valid phone, prod only)
 *   3. Motorway polygon match -> 130 (Motorway Police)
 *   4. Default -> 1122 (Rescue)
 */
import { create } from 'zustand';
import {
  APP_ENV,
  emergencyNumber,
  TEST_EMERGENCY_NUMBER,
  type AppEnv,
} from '@/lib/env';
import { kv } from '@/lib/kv';
import { checkMotorway } from './motorway';

const SETTINGS_KEY = 'safety.emergencySettings';

export type EmergencyNumberMode = 'auto' | 'custom';

export type EmergencySettingsData = {
  autoDialOptIn: boolean;
  mode: EmergencyNumberMode;
  customNumber: string;
};

const DEFAULTS: EmergencySettingsData = {
  autoDialOptIn: false,
  mode: 'auto',
  customNumber: '',
};

function loadInitial(): EmergencySettingsData {
  try {
    const raw = kv.get(SETTINGS_KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<EmergencySettingsData>) };
  } catch {
    return DEFAULTS;
  }
}

function persist(data: EmergencySettingsData) {
  try {
    kv.set(SETTINGS_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

export function validateEmergencyPhone(raw: string): string | null {
  const clean = raw.replace(/[\s-]/g, '');
  return /^\+?\d{3,15}$/.test(clean) ? clean : null;
}

export type EmergencySettingsStore = EmergencySettingsData & {
  setAutoDialOptIn: (v: boolean) => void;
  setMode: (mode: EmergencyNumberMode) => void;
  setCustomNumber: (num: string) => void;
};

export const useEmergencySettings = create<EmergencySettingsStore>((set, get) => ({
  ...loadInitial(),
  setAutoDialOptIn(autoDialOptIn) {
    set({ autoDialOptIn });
    persist({ ...get(), autoDialOptIn });
  },
  setMode(mode) {
    set({ mode });
    persist({ ...get(), mode });
  },
  setCustomNumber(customNumber) {
    set({ customNumber });
    persist({ ...get(), customNumber });
  },
}));

export type ResolvedEmergencyNumber = {
  number: string | null;
  isTest: boolean;
  reason: 'test_build' | 'custom' | 'motorway' | 'default';
  motorwayName: string | null;
};

export function resolveEmergencyNumber(params: {
  location?: { lat: number | null; lng: number | null } | null;
  settings?: Pick<EmergencySettingsData, 'mode' | 'customNumber'>;
  env?: AppEnv;
  testNumber?: string | null;
} = {}): ResolvedEmergencyNumber {
  const env = params.env ?? APP_ENV;
  const testNum = params.testNumber !== undefined ? params.testNumber : TEST_EMERGENCY_NUMBER;
  const lat = params.location?.lat ?? null;
  const lng = params.location?.lng ?? null;
  const motorway = checkMotorway(lat, lng);

  // 1. Non-prod builds ALWAYS resolve to TEST_EMERGENCY_NUMBER (cannot be bypassed)
  if (env !== 'prod') {
    const guarded = emergencyNumber('rescue', 'PK', env, testNum);
    return {
      number: guarded.number,
      isTest: true,
      reason: 'test_build',
      motorwayName: motorway.onMotorway ? motorway.name : null,
    };
  }

  // 2. Custom override (prod only)
  const settings = params.settings ?? useEmergencySettings.getState();
  if (settings.mode === 'custom') {
    const valid = validateEmergencyPhone(settings.customNumber);
    if (valid) {
      return {
        number: valid,
        isTest: false,
        reason: 'custom',
        motorwayName: null,
      };
    }
  }

  // 3. Motorway polygon -> 130
  if (motorway.onMotorway) {
    const mw = emergencyNumber('motorway', 'PK', env, testNum);
    return {
      number: mw.number,
      isTest: false,
      reason: 'motorway',
      motorwayName: motorway.name,
    };
  }

  // 4. Default -> 1122
  const def = emergencyNumber('rescue', 'PK', env, testNum);
  return {
    number: def.number,
    isTest: false,
    reason: 'default',
    motorwayName: null,
  };
}

