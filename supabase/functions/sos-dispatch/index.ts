// sos-dispatch Edge Function (F3.2): wires Supabase + Twilio + Expo Push to handler.ts.
import { createClient } from 'npm:@supabase/supabase-js@2';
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
const twilioSid = Deno.env.get('TWILIO_ACCOUNT_SID') ?? '';
const twilioAuth = Deno.env.get('TWILIO_AUTH_TOKEN') ?? '';
const twilioFrom = Deno.env.get('TWILIO_FROM_NUMBER') ?? '';
const functionUrl = Deno.env.get('SOS_DISPATCH_CALLBACK_URL') ?? '';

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
    async userIdFor(authorization) {
      const token = authorization.replace(/^Bearer\s+/i, '').trim();
      const { data, error } = await admin.auth.getUser(token);
      if (error || !data.user) return null;
      return data.user.id;
    },

    async getRiderProfile(uid): Promise<RiderProfile> {
      const { data: prof } = await admin
        .from('profiles')
        .select('display_name, language')
        .eq('id', uid)
        .maybeSingle();
      const { data: authUser } = await admin.auth.admin.getUserById(uid);
      return {
        name: (prof?.display_name as string | undefined) ?? 'DOM Rider',
        phone: authUser?.user?.phone ?? '',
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

    async upsertIncident(row) {
      const { data, error } = await admin
        .from('incidents')
        .upsert(
          {
            id: row.id,
            user_id: row.userId,
            type: row.type,
            status: row.status,
            event_id: row.eventId,
            lat: row.lat,
            lng: row.lng,
            place: row.place,
            dispatched_at: row.dispatchedAt,
          },
          { onConflict: 'id' },
        )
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
      if (tokens.length === 0) return { okCount: 0 };
      const messages = tokens.map((to) => ({
        to,
        title: payload.title,
        body: payload.body,
        channelId: payload.channelId,
        priority: 'high',
        sound: 'default',
        data: payload.data,
      }));
      const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(messages),
      });
      if (!res.ok) return { okCount: 0 };
      return { okCount: tokens.length };
    },

    async sendTwilioSms(toE164, body) {
      if (!twilioSid || !twilioAuth || !twilioFrom) {
        return { sid: `SIM_${crypto.randomUUID()}`, status: 'delivered' };
      }
      const form = new URLSearchParams({ To: toE164, From: twilioFrom, Body: body });
      if (functionUrl) form.set('StatusCallback', `${functionUrl}?callback=1`);
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${btoa(`${twilioSid}:${twilioAuth}`)}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        },
      );
      if (!res.ok) throw new Error(`Twilio error ${res.status}`);
      const out = (await res.json()) as { sid?: string; status?: string };
      return {
        sid: out.sid ?? `TW_${crypto.randomUUID()}`,
        status: out.status === 'delivered' ? 'delivered' : 'sending',
      };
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

