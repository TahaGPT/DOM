// push-fanout Edge Function (F4.1). JWT verified by the gateway; the handler also requires the caller to host the ride.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { sendExpoPush } from '../_shared/push.ts';
import { handleFanout } from './handler.ts';

const sb = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });

Deno.serve((req) =>
  handleFanout(req, {
    async userIdFor(authorization) {
      const { data, error } = await sb.auth.getUser(authorization.replace(/^Bearer\s+/i, '').trim());
      return error ? null : (data.user?.id ?? null);
    },
    async getEvent(eventId) {
      const { data } = await sb.from('events').select('host_id, title, status').eq('id', eventId).maybeSingle();
      return data ? { hostId: String(data.host_id), title: String(data.title), status: String(data.status) } : null;
    },
    async getUpdates(eventId, ids) {
      const { data } = await sb.from('event_updates').select('id, body').eq('event_id', eventId).in('id', ids);
      return (data ?? []).map((r) => ({ id: String(r.id), body: String(r.body) }));
    },
    async getAudience(eventId) {
      const { data } = await sb.from('event_attendees').select('user_id').eq('event_id', eventId).in('status', ['going', 'maybe']);
      return (data ?? []).map((r) => String(r.user_id));
    },
    async tokensFor(userIds) {
      if (userIds.length === 0) return [];
      const { data } = await sb.from('push_tokens').select('token').in('user_id', userIds);
      return (data ?? []).map((r) => String(r.token));
    },
    async sharingMembers(eventId) {
      const { data: sessions } = await sb.from('convoy_sessions').select('user_id, expires_at').eq('event_id', eventId).is('stopped_at', null);
      const active = (sessions ?? []).filter((s) => Date.parse(String(s.expires_at)) > Date.now()).map((s) => String(s.user_id));
      if (active.length === 0) return [];
      const { data } = await sb.from('event_attendees').select('user_id, role').eq('event_id', eventId).in('status', ['going', 'maybe']).in('user_id', active);
      return (data ?? []).map((r) => ({ userId: String(r.user_id), role: String(r.role) }));
    },
    async checkedIn(eventId) {
      const { data } = await sb.from('event_attendees').select('user_id').eq('event_id', eventId).in('status', ['going', 'maybe']).not('checked_in_at', 'is', null);
      return (data ?? []).map((r) => String(r.user_id));
    },
    async attendeeStatus(eventId, userIds) {
      if (userIds.length === 0) return [];
      const { data } = await sb.from('event_attendees').select('user_id, status, updated_at').eq('event_id', eventId).in('user_id', userIds);
      return (data ?? []).map((r) => ({ userId: String(r.user_id), status: String(r.status), updatedAt: String(r.updated_at) }));
    },
    async displayName(userId) {
      const { data } = await sb.from('profiles').select('display_name').eq('id', userId).maybeSingle();
      return (data?.display_name as string | null)?.trim() || 'A rider';
    },
    async send(messages) {
      let ok = 0;
      for (let i = 0; i < messages.length; i += 100) {
        ok += (await sendExpoPush(messages.slice(i, i + 100).map((m) => ({ ...m, channelId: 'ride_alerts', priority: 'high' as const })))).okCount;
      }
      return ok;
    },
  }),
);
