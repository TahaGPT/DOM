/** Push notification for riders who may have DOM in the background (F4.5). The server writes the words; we send ids. */
import type { AlertEvent } from '@dom/engine/convoy';
import { getSupabase } from '@/lib/supabase';

export function sendConvoyAlert(eventId: string, e: AlertEvent): void {
  void getSupabase().functions.invoke('push-fanout', { body: { kind: 'convoy_alert', eventId, riderId: e.riderId, state: e.kind } }).catch(() => {});
}

/** Quick message for riders whose phones may be in the background. The server checks the sender and writes the text. */
export function sendQuickPush(eventId: string, m: { id: string; to: 'all' | 'lead'; phrase: string | null; text: string | null }): void {
  void getSupabase().functions.invoke('push-fanout', { body: { kind: 'quick_msg', eventId, messageId: m.id, to: m.to, phrase: m.phrase, text: m.text } }).catch(() => {});
}
