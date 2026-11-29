// rescue-notify Edge Function (F3.8). Public (verify_jwt = false): called by bystanders from apps/live/rescue.html.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { readServerEnv } from '../_shared/env.ts';
import { createSmsSender } from '../_shared/sms.ts';
import { handleRescueNotify, type RescueTagRecord } from './handler.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const env = readServerEnv((k) => Deno.env.get(k));
const sms = createSmsSender((k) => Deno.env.get(k));
const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

Deno.serve((req) => {
  return handleRescueNotify(req, {
    smsPrefix: env.smsPrefix,
    async findTagByToken(token): Promise<RescueTagRecord | null> {
      const { data: tag } = await sb
        .from('rescue_tags')
        .select('id,rider_id,show_contacts,active,revoked_at')
        .eq('token', token)
        .maybeSingle();

      if (!tag) return null;

      const { data: profile } = await sb
        .from('profiles')
        .select('display_name')
        .eq('id', tag.rider_id)
        .maybeSingle();

      const fullName = String((profile as { display_name?: string } | null)?.display_name ?? 'Rider').trim();
      const firstName = fullName.split(/\s+/)[0] || 'Rider';

      const contactIds = Array.isArray(tag.show_contacts) ? tag.show_contacts : [];
      let contacts: RescueTagRecord['contacts'] = [];
      if (contactIds.length > 0) {
        const { data: contactRows } = await sb
          .from('emergency_contacts')
          .select('id,name,phone_e164')
          .eq('user_id', tag.rider_id)
          .is('deleted_at', null)
          .in('id', contactIds);
        contacts = (contactRows ?? []).map((c: { id: string; name: string; phone_e164: string | null }) => ({
          id: c.id,
          name: c.name,
          phoneE164: c.phone_e164,
        }));
      }

      return {
        id: tag.id,
        riderId: tag.rider_id,
        firstName,
        active: Boolean(tag.active),
        revokedAt: tag.revoked_at ?? null,
        contacts,
      };
    },

    async countRecentNotifications(tagId, sinceIso) {
      const { count } = await sb
        .from('rescue_tag_scans')
        .select('*', { count: 'exact', head: true })
        .eq('tag_id', tagId)
        .eq('notified', true)
        .gte('scanned_at', sinceIso);
      return count ?? 0;
    },

    async recordNotifiedScan(tagId) {
      await sb.from('rescue_tag_scans').insert({ tag_id: tagId, notified: true });
    },

    async sendSms(to, body) {
      const r = await sms(to, body);
      return { sid: r.sid, ok: r.ok };
    },
  });
});

