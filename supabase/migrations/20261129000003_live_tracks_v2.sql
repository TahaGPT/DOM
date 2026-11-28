-- F3.5: extend live_tracks (seen_at, reply_status, replied_at, last_battery) & incident_actions kinds (responder, seen, reply).
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.live_tracks
  add column if not exists seen_at      timestamptz,
  add column if not exists reply_status text check (reply_status in ('on_my_way', 'call_me', 'cant_come')),
  add column if not exists replied_at   timestamptz,
  add column if not exists last_battery integer;

alter table public.incident_actions
  drop constraint if exists incident_actions_kind_check;

alter table public.incident_actions
  add constraint incident_actions_kind_check
  check (kind in (
    'push_group', 'sms', 'sms_native', 'call', 'live_track',
    'followup_sms', 'followup_push', 'responder', 'seen', 'reply'
  ));

-- Ensure anon has zero direct access to live_tracks (reads happen only via live-track Edge Function).
revoke all on public.live_tracks from anon;

