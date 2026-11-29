import { createClient } from 'jsr:@supabase/supabase-js@2';
import { handlePushFanout } from './handler.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

Deno.serve(async (req) => {
  const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  return handlePushFanout(req, {
    async userIdFor(authorization) {
      const token = authorization.replace(/^Bearer\s+/i, '');
      if (!token) return null;
      const { data } = await sb.auth.getUser(token);
      return data.user?.id ?? null;
    },

    async getEventHostId(eventId) {
      const { data } = await sb.from('events').select('host_id').eq('id', eventId).maybeSingle();
      return (data as { host_id?: string } | null)?.host_id ?? null;
    },

    async getAttendeeTokens(eventId) {
      const { data: attendees } = await sb
        .from('event_attendees')
        .select('user_id')
        .eq('event_id', eventId)
        .in('status', ['going', 'maybe']);

      const userIds = (attendees ?? []).map((a: { user_id: string }) => a.user_id);
      if (userIds.length === 0) return [];

      const { data: tokens } = await sb
        .from('push_tokens')
        .select('user_id,token')
        .in('user_id', userIds);

      return (tokens ?? []).map((t: { user_id: string; token: string }) => ({
        userId: t.user_id,
        token: t.token,
      }));
    },

    async sendPushBatch(messages) {
      try {
        const res = await fetch(EXPO_PUSH_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(messages.map((m) => ({ ...m, priority: 'high' }))),
        });
        return res.ok;
      } catch {
        return false;
      }
    },
  });
});
