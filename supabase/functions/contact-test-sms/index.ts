// contact-test-sms Edge Function (F1.5).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { handle } from './handler.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

const TWILIO_SID = Deno.env.get('TWILIO_ACCOUNT_SID') ?? '';
const TWILIO_TOKEN = Deno.env.get('TWILIO_AUTH_TOKEN') ?? '';
const TWILIO_FROM = Deno.env.get('TWILIO_FROM_NUMBER') ?? '';
const VONAGE_KEY = Deno.env.get('VONAGE_API_KEY') ?? '';
const VONAGE_SECRET = Deno.env.get('VONAGE_API_SECRET') ?? '';
const VONAGE_FROM = Deno.env.get('VONAGE_FROM') ?? 'DOM';
const TEXTBELT_KEY = Deno.env.get('TEXTBELT_API_KEY') ?? '';
const SMS_GATEWAY_URL = Deno.env.get('SMS_GATEWAY_URL') ?? '';
const SMS_GATEWAY_KEY = Deno.env.get('SMS_GATEWAY_KEY') ?? '';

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
      if (TWILIO_SID && TWILIO_TOKEN && TWILIO_FROM) {
        const params = new URLSearchParams({
          To: toE164,
          From: TWILIO_FROM,
          Body: body,
          StatusCallback: `${url}/functions/v1/contact-test-sms?callback=1`,
        });
        const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${TWILIO_SID}/Messages.json`, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${btoa(`${TWILIO_SID}:${TWILIO_TOKEN}`)}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
        });
        if (!res.ok) throw new Error(`Twilio error ${res.status}`);
        const data = (await res.json()) as { sid: string; status?: string };
        return {
          sid: data.sid,
          status: data.status === 'delivered' ? 'delivered' : 'sending',
        };
      }

      if (VONAGE_KEY && VONAGE_SECRET) {
        const res = await fetch('https://rest.nexmo.com/sms/json', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            api_key: VONAGE_KEY,
            api_secret: VONAGE_SECRET,
            from: VONAGE_FROM,
            to: toE164.replace(/^\+/, ''),
            text: body,
          }),
        });
        if (!res.ok) throw new Error(`Vonage error ${res.status}`);
        const data = (await res.json()) as { messages?: Array<{ status?: string; 'message-id'?: string; 'error-text'?: string }> };
        const msg = data.messages?.[0];
        if (!msg || msg.status !== '0') throw new Error(`Vonage failed: ${msg?.['error-text'] ?? msg?.status ?? 'unknown'}`);
        return { sid: msg['message-id'] ?? `vonage_${Date.now()}`, status: 'sending' };
      }

      if (TEXTBELT_KEY) {
        const res = await fetch('https://textbelt.com/text', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: toE164, message: body, key: TEXTBELT_KEY }),
        });
        if (!res.ok) throw new Error(`Textbelt error ${res.status}`);
        const data = (await res.json()) as { success?: boolean; textId?: string; error?: string };
        if (!data.success) throw new Error(`Textbelt failed: ${data.error ?? 'unknown'}`);
        return { sid: String(data.textId ?? `tb_${Date.now()}`), status: 'sending' };
      }

      if (SMS_GATEWAY_URL) {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (SMS_GATEWAY_KEY) headers.Authorization = `Bearer ${SMS_GATEWAY_KEY}`;
        const res = await fetch(SMS_GATEWAY_URL, {
          method: 'POST',
          headers,
          body: JSON.stringify({ to: toE164, message: body }),
        });
        if (!res.ok) throw new Error(`SMS gateway error ${res.status}`);
        return { sid: `gw_${Date.now()}`, status: 'sending' };
      }

      throw new Error('No SMS provider configured');
    },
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

