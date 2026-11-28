/**
 * Unified permissions utility (F1.3).
 * Supports: locationForeground, locationBackground, motion, notifications, callPhone, contacts.
 * Pure status mapping with injected platform adapters so every branch is unit-tested in Jest.
 */
import { Linking, PermissionsAndroid, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { realLocationPermissions, realMotionPermissions, type RawPermissionResponse } from '@/sim/sources/realPermissions';

export type PermissionKind =
  | 'locationForeground'
  | 'locationBackground'
  | 'motion'
  | 'notifications'
  | 'callPhone'
  | 'contacts';

export type PermissionStatus = 'granted' | 'denied' | 'undetermined' | 'unavailable';

export const ONBOARDING_PERMISSION_KINDS: readonly PermissionKind[] = [
  'locationForeground',
  'locationBackground',
  'motion',
  'notifications',
  'callPhone',
];

export function isPermissionApplicable(kind: PermissionKind, platform: string = Platform.OS): boolean {
  if (kind === 'callPhone') return platform === 'android';
  if (kind === 'motion') return platform === 'ios';
  return true;
}

export function applicableOnboardingPermissions(platform: string = Platform.OS): PermissionKind[] {
  return ONBOARDING_PERMISSION_KINDS.filter((k) => isPermissionApplicable(k, platform));
}

export type PermissionAdapters = {
  platform: string;
  location: typeof realLocationPermissions;
  motion: typeof realMotionPermissions;
  notifications: {
    getPermissions: () => Promise<RawPermissionResponse>;
    requestPermissions: () => Promise<RawPermissionResponse>;
  };
  contacts: {
    getPermissions: () => Promise<RawPermissionResponse>;
    requestPermissions: () => Promise<RawPermissionResponse>;
  };
  callPhone: {
    check: () => Promise<boolean>;
    request: () => Promise<'granted' | 'denied' | 'never_ask_again'>;
  };
  openSettings: () => Promise<void>;
};

const defaultAdapters: PermissionAdapters = {
  platform: Platform.OS,
  location: realLocationPermissions,
  motion: realMotionPermissions,
  notifications: {
    getPermissions: () => Notifications.getPermissionsAsync(),
    requestPermissions: () => Notifications.requestPermissionsAsync(),
  },
  contacts: {
    getPermissions: () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Contacts = require('expo-contacts') as typeof import('expo-contacts');
      return Contacts.getPermissionsAsync();
    },
    requestPermissions: () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Contacts = require('expo-contacts') as typeof import('expo-contacts');
      return Contacts.requestPermissionsAsync();
    },
  },
  callPhone: {
    check: () => PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CALL_PHONE),
    request: () => PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CALL_PHONE),
  },
  openSettings: () => Linking.openSettings(),
};

function mapExpoStatus(res: RawPermissionResponse): PermissionStatus {
  if (res.granted || res.status === 'granted') return 'granted';
  if (res.status === 'denied') return 'denied';
  if (res.canAskAgain === false) return 'denied';
  return 'undetermined';
}

export async function getPermissionStatus(
  kind: PermissionKind,
  deps: Partial<PermissionAdapters> = {},
): Promise<PermissionStatus> {
  const a: PermissionAdapters = { ...defaultAdapters, ...deps };
  try {
    switch (kind) {
      case 'locationForeground':
        return mapExpoStatus(await a.location.getForeground());
      case 'locationBackground':
        return mapExpoStatus(await a.location.getBackground());
      case 'motion': {
        if (a.platform === 'web') return 'unavailable';
        const available = await a.motion.isAvailable();
        if (!available) return 'unavailable';
        if (a.platform === 'android') return 'granted';
        return mapExpoStatus(await a.motion.getPermissions());
      }
      case 'notifications':
        return mapExpoStatus(await a.notifications.getPermissions());
      case 'contacts':
        return mapExpoStatus(await a.contacts.getPermissions());
      case 'callPhone': {
        if (a.platform !== 'android') return 'unavailable';
        return (await a.callPhone.check()) ? 'granted' : 'undetermined';
      }
    }
  } catch {
    return 'unavailable';
  }
}

export async function requestPermission(
  kind: PermissionKind,
  deps: Partial<PermissionAdapters> = {},
): Promise<PermissionStatus> {
  const a: PermissionAdapters = { ...defaultAdapters, ...deps };
  try {
    switch (kind) {
      case 'locationForeground':
        return mapExpoStatus(await a.location.requestForeground());
      case 'locationBackground':
        return mapExpoStatus(await a.location.requestBackground());
      case 'motion': {
        if (a.platform === 'web') return 'unavailable';
        const available = await a.motion.isAvailable();
        if (!available) return 'unavailable';
        if (a.platform === 'android') return 'granted';
        return mapExpoStatus(await a.motion.requestPermissions());
      }
      case 'notifications':
        return mapExpoStatus(await a.notifications.requestPermissions());
      case 'contacts':
        return mapExpoStatus(await a.contacts.requestPermissions());
      case 'callPhone': {
        if (a.platform !== 'android') return 'unavailable';
        const result = await a.callPhone.request();
        return result === 'granted' ? 'granted' : 'denied';
      }
    }
  } catch {
    return 'denied';
  }
}

export async function openAppSettings(deps: Pick<Partial<PermissionAdapters>, 'openSettings'> = {}): Promise<void> {
  const fn = deps.openSettings ?? defaultAdapters.openSettings;
  await fn();
}

