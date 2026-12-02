// beacon-notify Edge Function (F7.7): wires Supabase + the shared SMS sender to handler.ts. JWT verified by the gateway.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createSmsSender, smsConfigured } from '../_shared/sms.ts';
import { handle, type ClaimedArrival } from './handler.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });
const get = (k: string) => Deno.env.get(k);
const send = createSmsSender(get);

Deno.serve((req) =>
  handle(req, {
    async getUserId(r) {
      const auth = r.headers.get('Authorization') ?? '';
      if (!auth) return null;
      const { data, error } = await admin.auth.getUser(auth.replace(/^Bearer\s+/i, '').trim());
      return error ? null : (data.user?.id ?? null);
    },
    smsAvailable: () => smsConfigured(get),
    async claimArrival(userId): Promise<ClaimedArrival | null> {
      const { data: cand } = await admin.from('beacons').select('id').eq('user_id', userId).not('arrived_at', 'is', null).is('arrival_sms_at', null).order('arrived_at', { ascending: false }).limit(1).maybeSingle();
      if (!cand) return null;
      // the claim: only one caller's update can change a row whose arrival_sms_at is still null
      const { data: won } = await admin.from('beacons').update({ arrival_sms_at: new Date().toISOString() }).eq('id', cand.id).is('arrival_sms_at', null).select('id, dest_label, arrived_at, recipients').maybeSingle();
      if (!won) return null;
      const { data: prof } = await admin.from('profiles').select('display_name').eq('id', userId).maybeSingle();
      const recipients = Array.isArray(won.recipients) ? (won.recipients as { name?: string; phone?: string }[]).filter((r) => r.name && r.phone).map((r) => ({ name: String(r.name), phone: String(r.phone) })) : [];
      return { id: String(won.id), riderName: (prof?.display_name as string | undefined)?.trim() || 'Your rider', destLabel: won.dest_label ? String(won.dest_label) : null, arrivedAt: String(won.arrived_at), recipients };
    },
    sendSms: async (to, body) => ({ ok: (await send(to, body)).ok }),
    async scrubRecipients(id) {
      const { data } = await admin.from('beacons').select('recipients').eq('id', id).maybeSingle();
      const names = Array.isArray(data?.recipients) ? (data!.recipients as { name?: string }[]).map((r) => ({ name: r.name })) : [];
      await admin.from('beacons').update({ recipients: names }).eq('id', id);
    },
  }),
);
