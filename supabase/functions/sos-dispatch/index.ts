// sos-dispatch Edge Function (F3.2): wires Supabase + SMS provider + Expo Push to handler.ts.
// Deployed with verify_jwt = false (supabase/config.jsonc) because Twilio's delivery callback carries no JWT; every other
// path authenticates the caller itself (userIdFor) and callbacks must carry a valid X-Twilio-Signature.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { readServerEnv } from '../_shared/env.ts';
import { createSmsSender } from '../_shared/sms.ts';
import { sendExpoPush } from '../_shared/push.ts';
import { verifiedTwilioForm } from '../_shared/twilioSignature.ts';
import {
  handle,
  type ActionKind,
  type ActionStatus,
  type DispatchContact,
  type IncidentActionRecord,
  type IncidentRecord,
  type RiderProfile,
} from './handler.ts';

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const twilioAuth = Deno.env.get('TWILIO_AUTH_TOKEN') ?? '';
const env = readServerEnv((k) => Deno.env.get(k));
const sms = createSmsSender((k) => Deno.env.get(k));
// Public URL Twilio calls back (must match exactly for the signature check).
const callbackUrl = `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/sos-dispatch?callback=1`;

const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

function toIncident(row: Record<string, unknown>): IncidentRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    type: row.type === 'manual' ? 'manual' : 'crash',
    status: String(row.status) as IncidentRecord['status'],
    eventId: row.event_id ? String(row.event_id) : null,
    lat: typeof row.lat === 'number' ? row.lat : null,
    lng: typeof row.lng === 'number' ? row.lng : null,
    place: typeof row.place === 'string' ? row.place : null,
    dispatchedAt: typeof row.dispatched_at === 'string' ? row.dispatched_at : null,
    resolvedAt: typeof row.resolved_at === 'string' ? row.resolved_at : null,
  };
}

function toAction(row: Record<string, unknown>): IncidentActionRecord {
  return {
    id: String(row.id),
    incidentId: String(row.incident_id),
    kind: String(row.kind) as ActionKind,
    targetLabel: String(row.target_label),
    targetContactId: row.target_contact_id ? String(row.target_contact_id) : null,
    providerSid: row.provider_sid ? String(row.provider_sid) : null,
    status: String(row.status) as ActionStatus,
    detail: row.detail ? String(row.detail) : null,
    createdAt: String(row.created_at),
  };
}

Deno.serve((req) =>
  handle(req, {
    liveBaseUrl: env.liveBaseUrl,
    emergencyNumber: env.emergencyNumber,
    smsPrefix: env.smsPrefix,
    statusCallbackUrl: twilioAuth ? callbackUrl : null,
    verifyCallback: (r) => verifiedTwilioForm(r, twilioAuth, callbackUrl),

    async userIdFor(authorization) {
      const token = authorization.replace(/^Bearer\s+/i, '').trim();
      const { data, error } = await admin.auth.getUser(token);
      if (error || !data.user) return null;
      return data.user.id;
    },

    async getRiderProfile(uid): Promise<RiderProfile> {
      const { data: prof } = await admin
        .from('profiles')
        .select('display_name, language, contact_phone')
        .eq('id', uid)
        .maybeSingle();
      const { data: authUser } = await admin.auth.admin.getUserById(uid);
      return {
        name: (prof?.display_name as string | undefined) ?? 'DOM Rider',
        // the login's own number (phone sign-in), else the one the rider typed in (email / Google sign-in)
        phone: authUser?.user?.phone ? `+${String(authUser.user.phone).replace(/^\+/, '')}` : ((prof?.contact_phone as string | undefined) ?? ''),
        language: prof?.language === 'ur' ? 'ur' : 'en',
      };
    },

    async getIncident(uid, incidentId) {
      const { data } = await admin
        .from('incidents')
        .select('*')
        .eq('id', incidentId)
        .eq('user_id', uid)
        .maybeSingle();
      return data ? toIncident(data) : null;
    },

    async claimIncident(row) {
      const { data, error } = await admin.rpc('claim_incident', {
        p_id: row.id,
        p_user: row.userId,
        p_type: row.type,
        p_event: row.eventId,
        p_lat: row.lat,
        p_lng: row.lng,
        p_place: row.place,
        p_at: row.at,
      });
      if (error) throw error;
      return data as 'claimed' | 'busy' | 'done' | 'forbidden';
    },

    async finishIncident(uid, incidentId, dispatchedAt) {
      const { data, error } = await admin
        .from('incidents')
        .update({ status: 'dispatched', dispatched_at: dispatchedAt })
        .eq('id', incidentId)
        .eq('user_id', uid)
        .select('*')
        .single();
      if (error) throw error;
      return toIncident(data);
    },

    async resolveIncident(uid, incidentId, resolvedAt) {
      const { data } = await admin
        .from('incidents')
        .update({ status: 'resolved', resolved_at: resolvedAt })
        .eq('id', incidentId)
        .eq('user_id', uid)
        .select('*')
        .maybeSingle();
      return data ? toIncident(data) : null;
    },

    async createLiveTrack(row) {
      const { data, error } = await admin
        .from('live_tracks')
        .upsert(
          {
            incident_id: row.incidentId,
            user_id: row.userId,
            token: row.token,
            event_id: row.eventId,
            expires_at: row.expiresAt,
            last_lat: row.lat,
            last_lng: row.lng,
            last_seen_at: row.lat !== null ? new Date().toISOString() : null,
          },
          { onConflict: 'incident_id' },
        )
        .select('token, expires_at')
        .single();
      if (error) throw error;
      return { token: String(data.token), expiresAt: String(data.expires_at) };
    },

    async getLiveTrackByIncident(incidentId) {
      const { data } = await admin
        .from('live_tracks')
        .select('token, expires_at')
        .eq('incident_id', incidentId)
        .maybeSingle();
      return data ? { token: String(data.token), expiresAt: String(data.expires_at) } : null;
    },

    async stopLiveTrack(incidentId, stoppedAt) {
      await admin.from('live_tracks').update({ stopped_at: stoppedAt }).eq('incident_id', incidentId);
    },

    async getEnabledContacts(uid): Promise<DispatchContact[]> {
      const { data } = await admin
        .from('emergency_contacts')
        .select('id, name, phone_e164, relationship, sms_enabled')
        .eq('user_id', uid)
        .is('deleted_at', null)
        .order('sort_order', { ascending: true });
      return (data ?? []).map((r) => ({
        id: String(r.id),
        name: String(r.name),
        phoneE164: String(r.phone_e164),
        relationship: r.relationship ? String(r.relationship) : null,
        smsEnabled: Boolean(r.sms_enabled),
      }));
    },

    async getConvoyPushTokens(_eventId, _excludeUid) {
      // Convoy sessions table lands in F4.4; returns empty until then.
      return [];
    },

    async sendExpoPush(tokens, payload) {
      const { okCount } = await sendExpoPush(
        tokens.map((to) => ({
          to,
          title: payload.title,
          body: payload.body,
          channelId: payload.channelId,
          priority: 'high' as const,
          sound: 'default' as const,
          data: payload.data,
        })),
      );
      return { okCount };
    },

    async sendSms(toE164, body) {
      const r = await sms(toE164, body, twilioAuth ? { statusCallback: callbackUrl } : undefined);
      return { sid: r.sid, status: r.status };
    },

    async insertAction(row) {
      const { data, error } = await admin
        .from('incident_actions')
        .insert({
          incident_id: row.incidentId,
          user_id: row.userId,
          kind: row.kind,
          target_label: row.targetLabel,
          target_contact_id: row.targetContactId ?? null,
          provider_sid: row.providerSid ?? null,
          status: row.status,
          detail: row.detail ?? null,
        })
        .select('*')
        .single();
      if (error) throw error;
      return toAction(data);
    },

    async listActions(incidentId) {
      const { data } = await admin
        .from('incident_actions')
        .select('*')
        .eq('incident_id', incidentId)
        .order('created_at', { ascending: true });
      return (data ?? []).map(toAction);
    },

    async updateActionBySid(providerSid, status) {
      await admin
        .from('incident_actions')
        .update({ status })
        .eq('provider_sid', providerSid);
    },
  }),
);

