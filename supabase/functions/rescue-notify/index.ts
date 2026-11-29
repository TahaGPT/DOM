import { createClient } from 'jsr:@supabase/supabase-js@2';
import { handleRescueNotify, type RescueTagRecord } from './handler.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const TWILIO_ACCOUNT_SID = Deno.env.get('TWILIO_ACCOUNT_SID') ?? '';
const TWILIO_AUTH_TOKEN = Deno.env.get('TWILIO_AUTH_TOKEN') ?? '';
const TWILIO_FROM = Deno.env.get('TWILIO_FROM') ?? '';

Deno.serve(async (req) => {
  const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  return handleRescueNotify(req, {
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
      if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_FROM) {
        return { sid: null, ok: false };
      }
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
        const json = (await res.json()) as { sid?: string };
        return { sid: json.sid ?? null, ok: res.ok };
      } catch {
        return { sid: null, ok: false };
      }
    },
  });
});

