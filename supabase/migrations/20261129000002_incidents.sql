-- F3.2: incidents, incident_actions, live_tracks, RLS, Realtime, and delete_user_data extension.
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. incidents table
create table public.incidents (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  type          text not null check (type in ('crash', 'manual')),
  status        text not null default 'dispatched'
                  check (status in ('countdown', 'dispatching', 'dispatched', 'resolved', 'cancelled')),
  event_id      uuid,
  lat           double precision,
  lng           double precision,
  place         text,
  triggered_at  timestamptz not null default now(),
  dispatched_at timestamptz,
  resolved_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table public.incidents is 'Crash & manual SOS incidents (F3.2/F3.3). Owner-only RLS; convoy access added in F4.4.';

create index incidents_user_triggered_idx
  on public.incidents (user_id, triggered_at desc);

create trigger incidents_updated_at
  before update on public.incidents
  for each row execute procedure public.set_updated_at();

alter table public.incidents enable row level security;

create policy "incidents: owner select"
  on public.incidents for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "incidents: owner insert"
  on public.incidents for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "incidents: owner update"
  on public.incidents for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "incidents: owner delete"
  on public.incidents for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.incidents from anon, authenticated;
grant select, insert, update, delete on public.incidents to authenticated;

-- 2. incident_actions table (delivery status for each dispatch step)
create table public.incident_actions (
  id                uuid primary key default gen_random_uuid(),
  incident_id       uuid not null references public.incidents (id) on delete cascade,
  user_id           uuid not null references auth.users (id) on delete cascade,
  kind              text not null
                      check (kind in ('push_group', 'sms', 'sms_native', 'call', 'live_track', 'followup_sms', 'followup_push')),
  target_label      text not null,
  target_contact_id uuid references public.emergency_contacts (id) on delete set null,
  provider_sid      text,
  status            text not null default 'sending'
                      check (status in ('sending', 'delivered', 'failed', 'composer_opened', 'active', 'stopped')),
  detail            text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

comment on table public.incident_actions is 'Per-channel SOS dispatch actions & delivery callbacks (F3.2).';

create index incident_actions_incident_idx
  on public.incident_actions (incident_id, created_at asc);

create index incident_actions_sid_idx
  on public.incident_actions (provider_sid)
  where provider_sid is not null;

create trigger incident_actions_updated_at
  before update on public.incident_actions
  for each row execute procedure public.set_updated_at();

alter table public.incident_actions enable row level security;

create policy "incident_actions: owner select"
  on public.incident_actions for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "incident_actions: owner insert"
  on public.incident_actions for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "incident_actions: owner update"
  on public.incident_actions for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "incident_actions: owner delete"
  on public.incident_actions for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.incident_actions from anon, authenticated;
grant select, insert, update, delete on public.incident_actions to authenticated;

-- Enable Realtime on incident_actions for live status updates
do $$
begin
  alter publication supabase_realtime add table public.incident_actions;
exception
  when undefined_object then null;
  when duplicate_object then null;
end $$;

-- 3. live_tracks table (2-hour expiring SOS live location tokens)
create table public.live_tracks (
  id           uuid primary key default gen_random_uuid(),
  incident_id  uuid not null references public.incidents (id) on delete cascade unique,
  user_id      uuid not null references auth.users (id) on delete cascade,
  token        text not null unique,
  event_id     uuid,
  expires_at   timestamptz not null,
  stopped_at   timestamptz,
  last_lat     double precision,
  last_lng     double precision,
  last_seen_at timestamptz,
  created_at   timestamptz not null default now()
);

comment on table public.live_tracks is 'Expiring live-location tracking tokens for active SOS incidents (F3.2/F3.5).';

create index live_tracks_token_idx
  on public.live_tracks (token)
  where stopped_at is null;

alter table public.live_tracks enable row level security;

create policy "live_tracks: owner select"
  on public.live_tracks for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "live_tracks: owner insert"
  on public.live_tracks for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "live_tracks: owner update"
  on public.live_tracks for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "live_tracks: owner delete"
  on public.live_tracks for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.live_tracks from anon, authenticated;
grant select, insert, update, delete on public.live_tracks to authenticated;

-- 4. Extend delete_user_data(target uuid)
create or replace function public.delete_user_data(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.live_tracks where user_id = target;
  delete from public.incident_actions where user_id = target;
  delete from public.incidents where user_id = target;
  delete from public.activities where user_id = target;
  delete from public.test_messages where user_id = target;
  delete from public.emergency_contacts where user_id = target;
  delete from public.bikes where user_id = target;
  delete from public.user_safety_settings where user_id = target;
  delete from public.push_tokens where user_id = target;
  delete from public.profiles where id = target;
end;
$$;

revoke execute on function public.delete_user_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_user_data(uuid) to service_role;

