/**
 * What happens after the rider arrives (F7.7): a local notification says what was done, and if the server could not send the
 * "reached safely" text (no SMS service, or a failure) a card on Home offers to send it from the rider's own messages app.
 * Kept on the phone only.
 */
import * as Notifications from 'expo-notifications';
import { create } from 'zustand';
import { t } from 'i18next';
import { kv } from '@/lib/kv';
import { arrivedMessage } from './messages';
import type { ActiveBeacon, NotifyResult, Recipient } from './types';

const KEY = 'family.pending.v1';
export type PendingTell = { message: string; recipients: Recipient[] };

export const usePendingTell = create<{ pending: PendingTell | null; set: (p: PendingTell) => void; clear: () => void }>((set) => ({
  pending: kv.getJson<PendingTell | null>(KEY, null),
  set: (p) => { kv.setJson(KEY, p); set({ pending: p }); },
  clear: () => { kv.remove(KEY); set({ pending: null }); },
}));

/** Who still needs telling: everyone if the server sent nothing, otherwise only the ones whose text failed. */
export function peopleToTell(a: ActiveBeacon, notify: NotifyResult | null): Recipient[] {
  if (!notify || !notify.smsAvailable || notify.sent === 0) return notify?.already ? [] : a.recipients;
  const failed = new Set((notify.results ?? []).filter((r) => !r.ok).map((r) => r.name));
  return a.recipients.filter((r) => failed.has(r.name));
}

export async function onBeaconArrived(a: ActiveBeacon, notify: NotifyResult | null): Promise<void> {
  const todo = peopleToTell(a, notify);
  const where = a.destination?.label ?? t('family.destinationFallback');
  const names = a.recipients.map((r) => r.name).join(', ');
  if (todo.length > 0) usePendingTell.getState().set({ message: arrivedMessage(a.destination), recipients: todo });
  const body = todo.length === 0 ? t('family.arrivedToldBody', { names, where }) : t('family.arrivedTellBody', { where });
  try {
    await Notifications.scheduleNotificationAsync({ content: { title: t('family.arrivedTitle', { where }), body }, trigger: null });
  } catch {
    // notifications off: the card on Home still shows
  }
}
