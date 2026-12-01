/**
 * Push notification registration, Android channels, and notification-tap routing (F1.6).
 *
 * Pure helpers (`createPushRegistrar`, `extractNotificationRoute`, `ensureNotificationChannels`) accept injected
 * dependencies so everything is unit-tested in Jest without native push modules.
 */
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { kv } from './kv';
import { getSupabase, isSupabaseConfigured } from './supabase';
import { resolveAppLink } from './linking';

export type ChannelDef = {
  id: string;
  name: string;
  importance: AndroidImportance;
  bypassDnd?: boolean;
  enableVibrate?: boolean;
  enableLights?: boolean;
  lockscreenVisibility?: AndroidNotificationVisibility;
};

export const NOTIFICATION_CHANNELS: readonly ChannelDef[] = [
  {
    id: 'default',
    name: 'General',
    importance: AndroidImportance.DEFAULT,
  },
  {
    id: 'ride_alerts',
    name: 'Ride alerts',
    importance: AndroidImportance.HIGH,
    enableVibrate: true,
  },
  {
    id: 'sos_critical',
    name: 'Emergency SOS',
    importance: AndroidImportance.MAX,
    bypassDnd: true,
    enableVibrate: true,
    enableLights: true,
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
  },
];

const LAST_TOKEN_KEY = (uid: string) => `push.lastToken.${uid}`;

export type ChannelApi = {
  setNotificationChannelAsync: (id: string, input: Notifications.NotificationChannelInput) => Promise<unknown>;
};

export async function ensureNotificationChannels(platform: string = Platform.OS, api: ChannelApi = Notifications) {
  if (platform !== 'android') return;
  for (const ch of NOTIFICATION_CHANNELS) {
    // Only send options that are set: an `undefined` value reaches Android as null and the native channel manager
    // crashes with a NullPointerException (seen in Expo Go on Android, 2026-11-29).
    const input: Notifications.NotificationChannelInput = { name: ch.name, importance: ch.importance };
    if (ch.bypassDnd !== undefined) input.bypassDnd = ch.bypassDnd;
    if (ch.enableVibrate !== undefined) input.enableVibrate = ch.enableVibrate;
    if (ch.enableLights !== undefined) input.enableLights = ch.enableLights;
    if (ch.lockscreenVisibility !== undefined) input.lockscreenVisibility = ch.lockscreenVisibility;
    try {
      await api.setNotificationChannelAsync(ch.id, input);
    } catch (e) {
      // A channel that can't be created must never crash start-up; the others are still attempted.
      console.warn(`[notifications] channel "${ch.id}" not created:`, e instanceof Error ? e.message : e);
    }
  }
}

/** Validates `data.route` from a push payload and returns a safe internal route or null. */
export function extractNotificationRoute(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const raw = (data as Record<string, unknown>).route;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const target = resolveAppLink(trimmed);
  return target.kind === 'route' ? target.route : null;
}

export type PushTokenSyncDeps = {
  getLastToken: (uid: string) => string | null;
  setLastToken: (uid: string, token: string) => void;
  upsertToken: (row: { user_id: string; token: string; platform: 'ios' | 'android' | 'web' }) => Promise<void>;
};

/** Upserts the Expo push token only when it changes for this rider (F1.6 acceptance). */
export async function syncPushToken(
  userId: string,
  token: string,
  platform: 'ios' | 'android' | 'web',
  deps: PushTokenSyncDeps,
): Promise<boolean> {
  if (!userId || !token) return false;
  if (deps.getLastToken(userId) === token) return false;
  await deps.upsertToken({ user_id: userId, token, platform });
  deps.setLastToken(userId, token);
  return true;
}

export function configureForegroundNotifications() {
  if (Platform.OS === 'web') return;
  Notifications.setNotificationHandler({
    handleNotification: async (n) => {
      // quick messages already arrive (and are spoken) through the live convoy channel while DOM is open
      const quiet = n.request.content.data?.type === 'quick_msg';
      return { shouldShowBanner: !quiet, shouldShowList: !quiet, shouldPlaySound: !quiet, shouldSetBadge: false };
    },
  });
}

/** Never rejects: callers fire it without awaiting, and push setup must never crash the app (Expo Go has no remote push). */
export async function registerPushTokenForUser(userId: string): Promise<string | null> {
  if (!userId || Platform.OS === 'web' || !isSupabaseConfigured()) return null;
  try {
    await ensureNotificationChannels();

    const existing = await Notifications.getPermissionsAsync();
    let granted = existing.granted;
    if (!granted && existing.canAskAgain) {
      const req = await Notifications.requestPermissionsAsync();
      granted = req.granted;
    }
    if (!granted) return null;

    const projectId =
      (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ??
      Constants.easConfig?.projectId;
    if (!projectId) return null;

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const platform = Platform.OS === 'ios' ? 'ios' : 'android';
    await syncPushToken(userId, token, platform, {
      getLastToken: (uid) => kv.get(LAST_TOKEN_KEY(uid)),
      setLastToken: (uid, t) => kv.set(LAST_TOKEN_KEY(uid), t),
      upsertToken: async (row) => {
        const { error } = await getSupabase()
          .from('push_tokens')
          .upsert(row, { onConflict: 'user_id,token' });
        if (error) throw error;
      },
    });
    return token;
  } catch (e) {
    if (__DEV__) console.warn('[push] token registration skipped:', e instanceof Error ? e.message : e);
    return null;
  }
}

export function handleNotificationTap(response: Notifications.NotificationResponse | null, navigate: (route: string) => void): boolean {
  const route = extractNotificationRoute(response?.notification?.request?.content?.data);
  if (!route) return false;
  navigate(route);
  return true;
}

