// contact-test-sms Edge Function (F1.5).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createSmsSender } from '../_shared/sms.ts';
import { verifiedTwilioForm } from '../_shared/twilioSignature.ts';
import { handle } from './handler.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

const TWILIO_AUTH = Deno.env.get('TWILIO_AUTH_TOKEN') ?? '';
const sms = createSmsSender((k) => Deno.env.get(k));
const callbackUrl = `${url.replace(/\/+$/, '')}/functions/v1/contact-test-sms?callback=1`;

// Deployed with verify_jwt = false so the provider's delivery callback reaches it; riders authenticate via userIdFor
// and callbacks must carry a valid X-Twilio-Signature.
Deno.serve((req) =>
  handle(req, {
    async userIdFor(authorization) {
      const { data, error } = await admin.auth.getUser(authorization.replace(/^Bearer\s+/, ''));
      return error ? null : (data.user?.id ?? null);
    },
    async countTodayMessages(uid) {
      const since = new Date();
      since.setUTCHours(0, 0, 0, 0);
      const { count, error } = await admin
        .from('test_messages')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', uid)
        .gte('created_at', since.toISOString());
      if (error) throw new Error(error.message);
      return count ?? 0;
    },
    async getContact(uid, contactId) {
      const { data, error } = await admin
        .from('emergency_contacts')
        .select('id, name, phone_e164')
        .eq('id', contactId)
        .eq('user_id', uid)
        .is('deleted_at', null)
        .maybeSingle();
      if (error || !data) return null;
      return { id: data.id, name: data.name, phoneE164: data.phone_e164 };
    },
    async getRiderName(uid) {
      const { data } = await admin.from('profiles').select('display_name').eq('id', uid).maybeSingle();
      return data?.display_name ?? 'Your rider';
    },
    async sendTwilioSms(toE164, body) {
      const r = await sms(toE164, body, TWILIO_AUTH ? { statusCallback: callbackUrl } : undefined);
      if (!r.ok) throw new Error(r.error ?? 'sms_failed');
      return { sid: r.sid ?? `local_${crypto.randomUUID()}`, status: 'sending' };
    },
    verifyCallback: (r) => verifiedTwilioForm(r, TWILIO_AUTH, callbackUrl),
    async recordTestMessage(entry) {
      const { data, error } = await admin
        .from('test_messages')
        .insert({
          user_id: entry.userId,
          contact_id: entry.contactId,
          to_e164: entry.toE164,
          body: entry.body,
          provider_sid: entry.providerSid,
          status: entry.status,
        })
        .select('id')
        .single();
      if (error) throw new Error(error.message);
      return data.id;
    },
    async updateMessageStatus(providerSid, status) {
      await admin.from('test_messages').update({ status }).eq('provider_sid', providerSid);
    },
  }),
);

