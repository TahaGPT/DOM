// help-dispatch Edge Function (F3.6). Deployed with verify_jwt = false (SMS delivery callbacks carry no JWT);
// every rider path authenticates via userIdFor, and callbacks must carry a valid X-Twilio-Signature.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { readServerEnv } from '../_shared/env.ts';
import { createSmsSender, smsConfigured } from '../_shared/sms.ts';
import { sendExpoPush } from '../_shared/push.ts';
import { verifiedTwilioForm } from '../_shared/twilioSignature.ts';
import { handleHelpDispatch, type CircleContact, type RecipientResult } from './handler.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const TWILIO_AUTH = Deno.env.get('TWILIO_AUTH_TOKEN') ?? '';
const env = readServerEnv((k) => Deno.env.get(k));
const sms = createSmsSender((k) => Deno.env.get(k));
const callbackUrl = `${SUPABASE_URL.replace(/\/+$/, '')}/functions/v1/help-dispatch?action=twilio_callback`;
const sb = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

Deno.serve((req) =>
  handleHelpDispatch(req, {
    smsPrefix: env.smsPrefix,
    smsAvailable: smsConfigured((k) => Deno.env.get(k)),
    verifyCallback: (r) => verifiedTwilioForm(r, TWILIO_AUTH, callbackUrl),

    async userIdFor(authorization) {
      const token = authorization.replace(/^Bearer\s+/i, '').trim();
      if (!token) return null;
      const { data, error } = await sb.auth.getUser(token);
      return error ? null : (data.user?.id ?? null);
    },

    async getRiderProfile(uid) {
      const { data } = await sb.from('profiles').select('display_name, language').eq('id', uid).maybeSingle();
      return {
        name: (data?.display_name as string | null)?.trim() || 'DOM Rider',
        language: data?.language === 'ur' ? 'ur' : 'en',
      };
    },

    async getCircleContacts(uid, ids): Promise<CircleContact[]> {
      const { data, error } = await sb
        .from('emergency_contacts')
        .select('id, name, phone_e164, sms_enabled')
        .eq('user_id', uid)
        .eq('help_circle', true)
        .is('deleted_at', null)
        .in('id', ids);
      if (error) throw error;
      return (data ?? []).map((r) => ({ id: r.id, name: r.name, phoneE164: r.phone_e164, smsEnabled: Boolean(r.sms_enabled) }));
    },

    async pushTokensForPhones(phones) {
      const { data, error } = await sb.rpc('push_tokens_for_phones', { p_phones: phones });
      if (error) throw error;
      const out: Record<string, string[]> = {};
      for (const r of (data ?? []) as { phone_e164: string; token: string }[]) (out[r.phone_e164] ??= []).push(r.token);
      return out;
    },

    async findRequest(uid, clientId) {
      const { data } = await sb.from('help_requests').select('id').eq('rider_id', uid).eq('client_id', clientId).maybeSingle();
      return (data as { id: string } | null) ?? null;
    },

    async createRequest(row) {
      const { data, error } = await sb.from('help_requests').insert(row).select('id').single();
      if (error) throw error;
      return data as { id: string };
    },

    async listRecipients(requestId): Promise<RecipientResult[]> {
      const { data } = await sb.from('help_request_recipients').select('contact_id, name, channel, status').eq('request_id', requestId);
      return (data ?? []).map((r) => ({ contactId: r.contact_id, name: r.name, channel: r.channel, status: r.status }));
    },

    async createRecipient(row) {
      const { data, error } = await sb.from('help_request_recipients').insert(row).select('id').single();
      if (error) throw error;
      return data as { id: string };
    },

    async updateRecipientStatus(id, status, extra) {
      await sb.from('help_request_recipients').update({ status, ...extra }).eq('id', id);
    },

    async updateRecipientStatusBySid(sid, status) {
      // monotonic: never move a recipient who has already seen/replied back to "delivered"
      await sb.from('help_request_recipients').update({ status }).eq('provider_sid', sid).in('status', ['sending', 'sent']);
    },

    async closeRequest(uid, requestId, status, at) {
      const { data } = await sb
        .from('help_requests')
        .update({ status, closed_at: at })
        .eq('id', requestId)
        .eq('rider_id', uid)
        .select('id');
      return (data ?? []).length > 0;
    },

    async sendPush(tokens, title, body, data) {
      const { okCount } = await sendExpoPush(tokens.map((to) => ({ to, title, body, data, priority: 'high' as const, sound: 'default' as const })));
      return okCount > 0;
    },

    async sendSms(to, body) {
      const r = await sms(to, body, TWILIO_AUTH ? { statusCallback: callbackUrl } : undefined);
      return { sid: r.sid, ok: r.ok };
    },
  }),
);
