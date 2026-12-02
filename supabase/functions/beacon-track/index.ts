// beacon-track Edge Function (F7.7): wires Supabase to handler.ts. Public (verify_jwt = false): the random token is the only credential.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { handle, type BeaconRow } from './handler.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

Deno.serve((req) =>
  handle(req, {
    async getBeaconByToken(token): Promise<BeaconRow | null> {
      const { data } = await admin.from('beacons').select('*').eq('token', token).maybeSingle();
      if (!data) return null;
      return {
        userId: String(data.user_id),
        expiresAt: String(data.expires_at),
        arrivedAt: data.arrived_at ? String(data.arrived_at) : null,
        stoppedAt: data.stopped_at ? String(data.stopped_at) : null,
        destLat: num(data.dest_lat),
        destLng: num(data.dest_lng),
        destLabel: data.dest_label ? String(data.dest_label) : null,
        lastLat: num(data.last_lat),
        lastLng: num(data.last_lng),
        lastBattery: num(data.last_battery),
        lastSpeedKmh: num(data.last_speed_kmh),
        lastSeenAt: data.last_seen_at ? String(data.last_seen_at) : null,
      };
    },
    async getRiderName(userId) {
      const { data } = await admin.from('profiles').select('display_name').eq('id', userId).maybeSingle();
      return (data?.display_name as string | undefined)?.trim() || 'A DOM rider';
    },
  }),
);
