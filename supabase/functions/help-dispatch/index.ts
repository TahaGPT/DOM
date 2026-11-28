import { handleHelpDispatch } from './handler.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const SUPABASE_JWT_SECRET = Deno.env.get('SUPABASE_JWT_SECRET') ?? '';
const LIVE_BASE_URL = Deno.env.get('LIVE_BASE_URL') ?? 'https://live.dom.app';
const TWILIO_ACCOUNT_SID = Deno.env.get('TWILIO_ACCOUNT_SID') ?? '';
const TWILIO_AUTH_TOKEN = Deno.env.get('TWILIO_AUTH_TOKEN') ?? '';
const TWILIO_FROM = Deno.env.get('TWILIO_FROM') ?? '';
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

Deno.serve(async (req) => {
  const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  return handleHelpDispatch(req, {
    liveBaseUrl: LIVE_BASE_URL,

    async userIdFor(authorization) {
      const token = authorization.replace(/^Bearer\s+/i, '');
      if (!token) return null;
      const { data } = await sb.auth.getUser(token);
      return data.user?.id ?? null;
    },

    async getRiderProfile(uid) {
      const { data } = await sb.from('profiles').select('display_name,phone_e164').eq('id', uid).single();
      return {
        name: (data as any)?.display_name ?? 'Rider',
        phone: (data as any)?.phone_e164 ?? '',
        language: 'en',
      };
    },

    async findRequest(uid, clientId) {
      const { data } = await sb
        .from('help_requests')
        .select('id')
        .eq('rider_id', uid)
        .eq('client_id', clientId)
        .maybeSingle();
      return data as { id: string } | null;
    },

    async createRequest(row) {
      const { data, error } = await sb.from('help_requests').insert(row).select('id').single();
      if (error) throw error;
      return data as { id: string };
    },

    async createRecipient(row) {
      const { data, error } = await sb.from('help_request_recipients').insert(row).select('id').single();
      if (error) throw error;
      return data as { id: string };
    },

    async updateRecipientStatus(id, status, extra) {
      await sb.from('help_request_recipients').update({ status, ...extra }).eq('id', id);
    },

    async updateRequestStatus(requestId, status) {
      await sb.from('help_requests')
        .update({ status, closed_at: new Date().toISOString() })
        .eq('id', requestId);
    },

    async sendPush(token, title, body, data) {
      try {
        const res = await fetch(EXPO_PUSH_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify([{ to: token, title, body, data, priority: 'high' }]),
        });
        return res.ok;
      } catch {
        return false;
      }
    },

    async sendSms(to, body) {
      try {
        const form = new URLSearchParams({ To: to, From: TWILIO_FROM, Body: body });
        const res = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${btoa(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`)}`,
              'content-type': 'application/x-www-form-urlencoded',
            },
            body: form.toString(),
          },
        );
        const json = await res.json() as any;
        return { sid: json.sid ?? null, ok: res.ok };
      } catch {
        return { sid: null, ok: false };
      }
    },
  });
});

