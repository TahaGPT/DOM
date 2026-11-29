-- Review fixes (2026-11-29) for the F1.4–F3.8 merges. Each block names the bug it closes.
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. SOS dispatch: atomic, owner-only claim of an incident id.
--    Before: sos-dispatch upserted `incidents` with the service role by client-supplied id, so a signed-in user could
--    overwrite (take over) someone else's incident, and two overlapping retries could both send SMS.
create or replace function public.claim_incident(
  p_id uuid,
  p_user uuid,
  p_type text,
  p_event uuid,
  p_lat double precision,
  p_lng double precision,
  p_place text,
  p_at timestamptz
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner  uuid;
  v_status text;
  v_since  timestamptz;
begin
  insert into public.incidents (id, user_id, type, status, event_id, lat, lng, place, triggered_at, dispatched_at)
  values (p_id, p_user, p_type, 'dispatching', p_event, p_lat, p_lng, p_place, p_at, p_at)
  on conflict (id) do nothing;
  if found then
    return 'claimed';
  end if;

  select user_id, status, coalesce(dispatched_at, updated_at)
    into v_owner, v_status, v_since
  from public.incidents
  where id = p_id
  for update;

  if v_owner is distinct from p_user then
    return 'forbidden';
  end if;
  if v_status in ('dispatched', 'resolved') then
    return 'done';
  end if;
  -- another request is dispatching it right now; a stuck claim (function crashed) can be retaken after 60 s
  if v_status = 'dispatching' and v_since > p_at - interval '60 seconds' then
    return 'busy';
  end if;

  update public.incidents
     set status = 'dispatching', type = p_type, event_id = p_event,
         lat = coalesce(p_lat, lat), lng = coalesce(p_lng, lng), place = coalesce(p_place, place),
         dispatched_at = p_at
   where id = p_id;
  return 'claimed';
end;
$$;

revoke execute on function public.claim_incident(uuid, uuid, text, uuid, double precision, double precision, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.claim_incident(uuid, uuid, text, uuid, double precision, double precision, text, timestamptz)
  to service_role;

-- 2. incident_actions: a rider may only add rows to THEIR OWN incidents.
--    Before: the insert policy checked only user_id = auth.uid(), so anyone could add fake "SMS delivered" rows to
--    another rider's SOS status screen. Responders now reply through live-track (token-based) instead.
drop policy if exists "incident_actions: owner insert" on public.incident_actions;
create policy "incident_actions: owner insert"
  on public.incident_actions for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.incidents i where i.id = incident_id and i.user_id = (select auth.uid()))
  );

-- 3. live_tracks: tokens and expiry are server-owned. The app may only report its position/battery.
--    Before: the owner could insert tracks with any token or push expires_at into the future (defeating auto-expiry).
drop policy if exists "live_tracks: owner insert" on public.live_tracks;
drop policy if exists "live_tracks: owner delete" on public.live_tracks;
revoke insert, update, delete on public.live_tracks from authenticated;
grant update (last_lat, last_lng, last_battery, last_seen_at) on public.live_tracks to authenticated;

-- 4. Help Circle: recipient status changes reach the rider's screen (Realtime), and the server can find which
--    circle members are DOM users (push) without trusting phone numbers or tokens sent by the client.
do $$
begin
  alter publication supabase_realtime add table public.help_request_recipients;
exception
  when undefined_object then null;
  when duplicate_object then null;
end $$;

alter table public.help_request_recipients
  add column if not exists provider_sid text;
create index if not exists help_request_recipients_sid_idx
  on public.help_request_recipients (provider_sid) where provider_sid is not null;

create or replace function public.push_tokens_for_phones(p_phones text[])
returns table (phone_e164 text, token text)
language sql
stable
security definer
set search_path = ''
as $$
  select '+' || u.phone as phone_e164, pt.token
  from auth.users u
  join public.push_tokens pt on pt.user_id = u.id
  where u.phone is not null
    and ('+' || u.phone) = any (p_phones);
$$;

revoke execute on function public.push_tokens_for_phones(text[]) from public, anon, authenticated;
grant execute on function public.push_tokens_for_phones(text[]) to service_role;

-- 5. bikes: security-definer trigger without a pinned search_path (schema-hijack risk), and a year cap that would
--    reject next year's models from 2028.
create or replace function public.check_bike_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit int := 1;  -- default free-tier limit (F7.3 will add subscriptions)
  v_count int;
begin
  begin
    execute 'select coalesce(max(bike_limit), 1) from public.subscriptions where user_id = $1'
      into v_limit using new.user_id;
  exception when undefined_table then
    v_limit := 1;
  end;
  select count(*) into v_count from public.bikes where user_id = new.user_id and deleted_at is null;
  if v_count >= v_limit then
    raise exception 'PRO_LIMIT_BIKES'
      using hint = format('Free tier allows %s bike(s). Upgrade to Pro for unlimited bikes.', v_limit);
  end if;
  return new;
end;
$$;

do $$
declare
  c text;
begin
  select conname into c from pg_constraint
   where conrelid = 'public.bikes'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%year%2027%';
  if c is not null then
    execute format('alter table public.bikes drop constraint %I', c);
  end if;
end $$;
alter table public.bikes add constraint bikes_year_check check (year >= 1970 and year <= 2100);

-- 6. help_requests.client_id: help-dispatch has always inserted it (idempotency key) but the column was never
--    created, so EVERY Help Circle request failed on the server with a 500.
alter table public.help_requests
  add column if not exists client_id uuid;
create unique index if not exists help_requests_rider_client_idx
  on public.help_requests (rider_id, client_id) where client_id is not null;

-- 7. profiles: the profile screen (F1.4) reads/writes bio, units, is_public and avatar_path, which never existed, so
--    loading or saving a profile failed against a real database. Riders also lacked update rights on them.
alter table public.profiles
  add column if not exists bio         text check (bio is null or char_length(bio) <= 160),
  add column if not exists units       text not null default 'metric' check (units in ('metric', 'imperial')),
  add column if not exists is_public   boolean not null default false,
  add column if not exists avatar_path text check (avatar_path is null or char_length(avatar_path) <= 300);

grant update (bio, units, is_public, avatar_path) on public.profiles to authenticated;

-- public_profiles keeps exposing only public fields; avatar_path joins avatar_url (both point at public images).
create or replace view public.public_profiles
  with (security_barrier = true)
  as select id, display_name, avatar_url, city, avatar_path from public.profiles;
revoke all on public.public_profiles from anon, authenticated;
grant select on public.public_profiles to authenticated;
