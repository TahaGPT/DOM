/**
 * TypeScript bindings for the local `auto-dial` Expo module (F3.4).
 * Fails soft in Expo Go / web / Jest where the native module is absent.
 */
import { Platform } from 'react-native';

export type AutoDialResult = 'placed' | 'no_permission' | 'unavailable' | 'error';

export type NativeAutoDialModule = {
  isAvailable: () => boolean;
  placeCall: (number: string) => Promise<string>;
};

let overrideNative: NativeAutoDialModule | null = null;

export function setNativeAutoDialForTests(mod: NativeAutoDialModule | null) {
  overrideNative = mod;
}

function getNative(): NativeAutoDialModule | null {
  if (overrideNative) return overrideNative;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core') as {
      requireOptionalNativeModule?: (name: string) => NativeAutoDialModule | null;
    };
    return requireOptionalNativeModule?.('AutoDial') ?? null;
  } catch {
    return null;
  }
}

export function isAvailable(): boolean {
  if (Platform.OS !== 'android' && !overrideNative) return false;
  const mod = getNative();
  if (!mod) return false;
  try {
    return Boolean(mod.isAvailable());
  } catch {
    return false;
  }
}

export function mapNativeResult(raw: string): AutoDialResult {
  if (raw === 'placed' || raw === 'no_permission' || raw === 'unavailable' || raw === 'error') {
    return raw;
  }
  return 'error';
}

export async function placeCall(number: string): Promise<AutoDialResult> {
  const clean = number.replace(/[\s-]/g, '');
  if (!clean) return 'error';
  const mod = getNative();
  if (!mod || !isAvailable()) return 'unavailable';
  try {
    const res = await mod.placeCall(clean);
    return mapNativeResult(res);
  } catch {
    return 'error';
  }
}

