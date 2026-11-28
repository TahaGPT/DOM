/**
 * Emergency auto-dial (Android) & call fallback (iOS) orchestrator (F3.4).
 */
import { Platform } from 'react-native';
import { placeCall, type AutoDialResult } from '../../../modules/auto-dial/src';
import { speak } from '@/features/voice/tts';
import type { AppEnv } from '@/lib/env';
import {
  resolveEmergencyNumber,
  useEmergencySettings,
  type EmergencySettingsData,
  type ResolvedEmergencyNumber,
} from './emergencyNumber';

export type EmergencyCallOutcome = {
  placed: boolean;
  fallbackToUi: boolean;
  status: 'delivered' | 'failed' | 'sending';
  detail: string;
  resolved: ResolvedEmergencyNumber;
};

export type EmergencyCallDeps = {
  platform: string;
  placeCall: (number: string) => Promise<AutoDialResult>;
  speak: (text: string) => void;
};

const defaultDeps: EmergencyCallDeps = {
  platform: Platform.OS,
  placeCall,
  speak: (text) => speak(text, { priority: 'critical', interrupt: true }),
};

export async function emergencyCall(
  ctx: {
    lat: number | null;
    lng: number | null;
    settings?: EmergencySettingsData;
    env?: AppEnv;
    testNumber?: string | null;
  },
  deps: EmergencyCallDeps = defaultDeps,
): Promise<EmergencyCallOutcome> {
  const settings = ctx.settings ?? useEmergencySettings.getState();
  const resolved = resolveEmergencyNumber({
    location: { lat: ctx.lat, lng: ctx.lng },
    settings,
    env: ctx.env,
    testNumber: ctx.testNumber,
  });

  if (!resolved.number) {
    return {
      placed: false,
      fallbackToUi: true,
      status: 'failed',
      detail: 'no_number',
      resolved,
    };
  }

  // Only Android with explicit opt-in attempts ACTION_CALL
  if (deps.platform === 'android' && settings.autoDialOptIn) {
    deps.speak(`Calling ${resolved.number} now`);
    const result = await deps.placeCall(resolved.number);
    if (result === 'placed') {
      return {
        placed: true,
        fallbackToUi: false,
        status: 'delivered',
        detail: 'placed',
        resolved,
      };
    }
    return {
      placed: false,
      fallbackToUi: true,
      status: 'failed',
      detail: result,
      resolved,
    };
  }

  // iOS or Android without opt-in -> big Call button on StatusScreen
  return {
    placed: false,
    fallbackToUi: true,
    status: 'sending',
    detail: 'tap_to_call',
    resolved,
  };
}

