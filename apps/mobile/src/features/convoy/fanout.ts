/** Push notification for riders who may have DOM in the background (F4.5). The server writes the words; we send ids. */
import type { AlertEvent } from '@dom/engine/convoy';
import { getSupabase } from '@/lib/supabase';

export function sendConvoyAlert(eventId: string, e: AlertEvent): void {
  void getSupabase().functions.invoke('push-fanout', { body: { kind: 'convoy_alert', eventId, riderId: e.riderId, state: e.kind } }).catch(() => {});
}
