// live-track Edge Function (F3.5): wires Supabase + HMAC JWT signing to handler.ts.
// Public (verify_jwt = false): the 2-hour random token in the link is the only credential.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { handle, type LiveTrackRow, type ReplyKind } from './handler.ts';

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
// Never fall back to a hard-coded secret: without SUPABASE_JWT_SECRET the page simply polls this function.
const jwtSecret = Deno.env.get('SUPABASE_JWT_SECRET') ?? '';

const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

function base64Url(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function signHs256(payload: Record<string, unknown>, secret: string): Promise<string> {
  const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64Url(JSON.stringify(payload));
  const data = new TextEncoder().encode(`${header}.${body}`);
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, data));
  return `${header}.${body}.${base64Url(sig)}`;
}

Deno.serve((req) =>
  handle(req, {
    async getTrackByToken(token): Promise<LiveTrackRow | null> {
      const { data } = await admin
        .from('live_tracks')
        .select('*')
        .eq('token', token)
        .maybeSingle();
      if (!data) return null;
      return {
        id: String(data.id),
        incidentId: String(data.incident_id),
        userId: String(data.user_id),
        token: String(data.token),
        expiresAt: String(data.expires_at),
        stoppedAt: data.stopped_at ? String(data.stopped_at) : null,
        lastLat: typeof data.last_lat === 'number' ? data.last_lat : null,
        lastLng: typeof data.last_lng === 'number' ? data.last_lng : null,
        lastBattery: typeof data.last_battery === 'number' ? data.last_battery : null,
        lastSeenAt: data.last_seen_at ? String(data.last_seen_at) : null,
        seenAt: data.seen_at ? String(data.seen_at) : null,
        replyStatus: (data.reply_status as ReplyKind | null) ?? null,
      };
    },

    async getRiderSummary(uid) {
      const { data: prof } = await admin
        .from('profiles')
        .select('display_name')
        .eq('id', uid)
        .maybeSingle();
      const { data: authUser } = await admin.auth.admin.getUserById(uid);
      return {
        displayName: (prof?.display_name as string | undefined) ?? 'DOM Rider',
        phone: authUser?.user?.phone ?? '',
      };
    },

    async markSeenOnce(token, seenAtIso) {
      await admin
        .from('live_tracks')
        .update({ seen_at: seenAtIso })
        .eq('token', token)
        .is('seen_at', null);
    },

    async recordReply(token, reply, repliedAtIso) {
      await admin
        .from('live_tracks')
        .update({ reply_status: reply, replied_at: repliedAtIso })
        .eq('token', token);
    },

    async insertIncidentAction(row) {
      await admin.from('incident_actions').insert({
        incident_id: row.incidentId,
        user_id: row.userId,
        kind: row.kind,
        target_label: row.targetLabel,
        detail: row.detail ?? null,
        status: 'delivered',
      });
    },

    async signRealtimeJwt(channel, expiresAtIso) {
      if (!jwtSecret) return null;
      const exp = Math.floor(Date.parse(expiresAtIso) / 1000);
      return signHs256({ role: 'anon', live_channel: channel, exp }, jwtSecret);
    },
  }),
);

