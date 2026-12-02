/**
 * What happens after the rider arrives (F7.7). The page the family is watching switches to "reached safely ✓" by itself.
 * DOM also reminds the rider to tell them on WhatsApp (a notification, and a card on Home with one button per person), because
 * only the rider's own phone can send a WhatsApp message. Kept on the phone only.
 */
import * as Notifications from 'expo-notifications';
import { create } from 'zustand';
import { t } from 'i18next';
import { kv } from '@/lib/kv';
import { arrivedMessage } from './messages';
import type { ActiveBeacon, Recipient } from './types';

const KEY = 'family.pending.v1';
export type PendingTell = { message: string; recipients: Recipient[] };

export const usePendingTell = create<{ pending: PendingTell | null; set: (p: PendingTell) => void; clear: () => void }>((set) => ({
  pending: kv.getJson<PendingTell | null>(KEY, null),
  set: (p) => { kv.setJson(KEY, p); set({ pending: p }); },
  clear: () => { kv.remove(KEY); set({ pending: null }); },
}));

export async function onBeaconArrived(a: ActiveBeacon): Promise<void> {
  const where = a.destination?.label ?? t('family.destinationFallback');
  usePendingTell.getState().set({ message: arrivedMessage(a.destination), recipients: a.recipients });
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title: t('family.arrivedTitle', { where }), body: t('family.arrivedBody', { names: a.recipients.map((r) => r.name).join(', ') }), data: { route: '/' } },
      trigger: null,
    });
  } catch {
    // notifications off: the card on Home still shows
  }
}
