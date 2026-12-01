/** The app's convoy controller (F4.4): wires session.ts to Supabase, the GPS hub, battery and notifications. */
import { Platform } from 'react-native';
import * as Battery from 'expo-battery';
import * as Notifications from 'expo-notifications';
import { queue, registerQueueHandler } from '@/lib/queue';
import { getSupabase } from '@/lib/supabase';
import i18n from '@/lib/i18n';
import { locationHub } from '@/sim/sensors';
import { useSession } from '@/features/auth/session';
import type { EndReason } from './convoyStore';
import { MAX_RESEND_AGE_MS } from './publisher';
import { createConvoyController, type ConvoyDeps, type ServerStatus } from './session';

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : null);

async function rpc(fn: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await getSupabase().rpc(fn, args);
  if (error) throw error;
  return data;
}

registerQueueHandler('convoy.stop', async (item) => {
  const { eventId } = item.payload as { eventId: string };
  if (convoy.activeEventId() === eventId) return; // the rider has opted in again since this Stop was saved
  await rpc('stop_convoy_session', { p_event: eventId });
});

let batteryPct: number | null = null;
const readBattery = () => {
  if (Platform.OS === 'web') return;
  void Battery.getBatteryLevelAsync()
    .then((l) => {
      batteryPct = l >= 0 ? Math.round(l * 100) : null;
    })
    .catch(() => {});
};

const deps: ConvoyDeps = {
  myId: () => useSession.getState().userId,
  start: async (eventId) => {
    readBattery();
    await rpc('start_convoy_session', { p_event: eventId });
  },
  stop: async (eventId) => void (await rpc('stop_convoy_session', { p_event: eventId })),
  stopLater: (eventId) => void queue.enqueue('convoy.stop', { eventId }),
  status: async (eventId): Promise<ServerStatus> => {
    readBattery();
    const r = ((await rpc('convoy_status', { p_event: eventId })) as Row[] | null)?.[0] ?? {};
    return {
      active: r.active === true,
      stopReason: str(r.stop_reason) as EndReason | null,
      topic: str(r.topic),
      startedAt: str(r.started_at),
      expiresAt: str(r.expires_at),
      sharers: Array.isArray(r.sharers) ? (r.sharers as string[]) : [],
    };
  },
  openChannel: async (topic, handlers) => {
    const sb = getSupabase();
    await sb.realtime.setAuth(); // private channels are authorised with the rider's own token
    const channel = sb.channel(topic, { config: { private: true, broadcast: { self: false } } });
    channel.on('broadcast', { event: '*' }, (m) => handlers.onEvent(String(m.event), m.payload));
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') handlers.onState('joined');
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') handlers.onState('lost');
    });
    return {
      send: (event, payload) => void channel.send({ type: 'broadcast', event, payload }),
      close: () => void sb.removeChannel(channel),
    };
  },
  subscribeLocation: (fn) => {
    // GPS may already be running for the screen you shared from: start with the position it has, at its real age
    const have = locationHub.snapshot();
    const unsubscribe = locationHub.subscribe((fix) => fn(fix));
    const ageMs = have.latest ? Date.now() - have.latest.t : NaN;
    if (have.latest && have.status === 'running' && ageMs >= 0 && ageMs < MAX_RESEND_AGE_MS) fn(have.latest, ageMs);
    return unsubscribe;
  },
  battery: () => batteryPct,
  notifyEnded: (reason, title) => {
    if (Platform.OS === 'web') return;
    // no coordinates in the text: it can show on the lock screen
    void Notifications.scheduleNotificationAsync({
      content: { title: i18n.t('convoy.ended.notificationTitle'), body: i18n.t(`convoy.ended.${reason}`, { title }) },
      trigger: null,
    }).catch(() => {});
  },
};

const realConvoy = createConvoyController(deps);
// dev builds: while a simulated ride is on, the group is the bot riders (sim/convoyBridge.ts); production keeps the real one
export const convoy: typeof realConvoy =
  process.env.EXPO_PUBLIC_APP_ENV !== 'prod'
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require('@/sim/convoyBridge') as typeof import('@/sim/convoyBridge')).wrapController(realConvoy)
    : realConvoy;

/** Signing out (or switching rider) ends sharing on this phone. */
export function startConvoyBinding(): () => void {
  return useSession.subscribe((s, prev) => {
    if (prev.userId && s.userId !== prev.userId) void convoy.stopSharing('signed_out');
  });
}
