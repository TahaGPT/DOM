-- F4.3 — Ride-day check-in (geofence / host QR / manual), "on my way", Lead/Sweep roles and Start ride.
-- Every rule lives in security-definer functions; the QR secret never leaves the database.
-- ─────────────────────────────────────────────────────────────────────────────
create extension if not exists pgcrypto with schema extensions;

alter table public.events add column if not exists started_at timestamptz;

alter table public.event_attendees
  add column if not exists check_in_method text check (check_in_method is null or check_in_method in ('geofence', 'qr', 'manual', 'host')),
  add column if not exists on_the_way_eta timestamptz;

-- exactly one Lead and one Sweep per ride
create unique index if not exists event_attendees_one_lead on public.event_attendees (event_id) where role = 'lead';
create unique index if not exists event_attendees_one_sweep on public.event_attendees (event_id) where role = 'sweep';

-- A rider who is no longer coming loses their role and check-in (so Lead/Sweep never points at someone absent).
create or replace function public.event_attendees_reset_ride_day()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status not in ('going', 'maybe') then
    new.role := 'rider';
    new.checked_in_at := null;
    new.check_in_method := null;
    new.on_the_way_eta := null;
  end if;
  return new;
end;
$$;

create trigger event_attendees_reset_ride_day
  before update of status on public.event_attendees
  for each row execute procedure public.event_attendees_reset_ride_day();

-- per-ride secret for the rotating check-in QR. No policies: only the functions below can read it.
create table public.event_secrets (
  event_id uuid primary key references public.events (id) on delete cascade,
  secret   bytea not null default extensions.gen_random_bytes(32)
);
alter table public.event_secrets enable row level security;
revoke all on public.event_secrets from anon, authenticated;

create or replace function public.checkin_code(p_event uuid, p_minute bigint)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select substr(encode(extensions.hmac(convert_to(p_event::text || '|' || p_minute::text, 'utf8'), s.secret, 'sha256'), 'hex'), 1, 16)
  from public.event_secrets s where s.event_id = p_event;
$$;
revoke execute on function public.checkin_code(uuid, bigint) from public, anon, authenticated;

/** The ride-day window: from 60 minutes before the start until the ride ends (12 h safety cap). */
create or replace function public.event_checkin_open(p_status text, p_starts timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_status in ('published', 'live') and now() >= p_starts - interval '60 minutes' and (p_status = 'live' or now() <= p_starts + interval '12 hours');
$$;

/** Host only: the QR text to show now. Changes every minute; accepted for the current and previous minute. */
create or replace function public.checkin_qr_token(p_event uuid)
returns table (token text, expires_at timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_minute bigint := floor(extract(epoch from now()) / 60);
begin
  if not public.is_event_host(p_event) then
    raise exception 'NOT_HOST';
  end if;
  insert into public.event_secrets (event_id) values (p_event) on conflict (event_id) do nothing;
  return query select 'DOMCHK:' || p_event::text || ':' || v_minute::text || ':' || public.checkin_code(p_event, v_minute),
                      to_timestamp((v_minute + 1) * 60);
end;
$$;
revoke execute on function public.checkin_qr_token(uuid) from public, anon;
grant execute on function public.checkin_qr_token(uuid) to authenticated;

/**
 * Check in. 'geofence' needs a position within 200 m of the meeting point (the app triggers at 150 m);
 * 'qr' needs a fresh host code; 'manual' is the host marking someone else (p_user).
 * Idempotent: a second check-in returns the first time.
 */
create or replace function public.check_in(
  p_event uuid,
  p_method text,
  p_token text default null,
  p_lat double precision default null,
  p_lng double precision default null,
  p_user uuid default null
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ev public.events%rowtype;
  v_target uuid;
  v_status text;
  v_at timestamptz;
  v_parts text[];
  v_minute bigint;
  v_now_minute bigint := floor(extract(epoch from now()) / 60);
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  if p_method not in ('geofence', 'qr', 'manual') then raise exception 'BAD_METHOD'; end if;
  select * into v_ev from public.events where id = p_event;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;

  if p_method = 'manual' then
    if v_ev.host_id <> v_uid then raise exception 'NOT_HOST'; end if;
    v_target := coalesce(p_user, v_uid);
  else
    v_target := v_uid;
  end if;

  select a.status, a.checked_in_at into v_status, v_at
    from public.event_attendees a where a.event_id = p_event and a.user_id = v_target for update;
  if v_status is null or v_status not in ('going', 'maybe') then raise exception 'NOT_ATTENDING'; end if;
  if not public.event_checkin_open(v_ev.status, v_ev.starts_at) then raise exception 'CHECKIN_CLOSED'; end if;
  if v_at is not null then return v_at; end if;

  if p_method = 'geofence' then
    if p_lat is null or p_lng is null then raise exception 'NO_LOCATION'; end if;
    if not extensions.st_dwithin(v_ev.meet_point, extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography, 200) then
      raise exception 'TOO_FAR';
    end if;
  elsif p_method = 'qr' then
    v_parts := string_to_array(coalesce(p_token, ''), ':');
    if coalesce(array_length(v_parts, 1), 0) <> 4 or v_parts[1] <> 'DOMCHK' or v_parts[2] <> p_event::text or v_parts[3] !~ '^[0-9]{1,12}$' then
      raise exception 'BAD_CODE';
    end if;
    v_minute := v_parts[3]::bigint;
    if v_minute < v_now_minute - 1 or v_minute > v_now_minute + 1 then raise exception 'CODE_EXPIRED'; end if;
    if v_parts[4] is distinct from public.checkin_code(p_event, v_minute) then raise exception 'BAD_CODE'; end if;
  end if;

  update public.event_attendees
     set checked_in_at = now(), check_in_method = p_method, on_the_way_eta = null
   where event_id = p_event and user_id = v_target
   returning checked_in_at into v_at;
  return v_at;
end;
$$;
revoke execute on function public.check_in(uuid, text, text, double precision, double precision, uuid) from public, anon;
grant execute on function public.check_in(uuid, text, text, double precision, double precision, uuid) to authenticated;

/** "I'm on my way" with an optional ETA in minutes; null minutes with p_on = false clears it. */
create or replace function public.set_on_the_way(p_event uuid, p_eta_minutes int)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ev public.events%rowtype;
  v_eta timestamptz;
begin
  select * into v_ev from public.events where id = p_event;
  if not found or not public.event_checkin_open(v_ev.status, v_ev.starts_at) then raise exception 'CHECKIN_CLOSED'; end if;
  if p_eta_minutes is not null and (p_eta_minutes < 1 or p_eta_minutes > 600) then raise exception 'BAD_ETA'; end if;
  update public.event_attendees
     set on_the_way_eta = case when p_eta_minutes is null then null else now() + make_interval(mins => p_eta_minutes) end
   where event_id = p_event and user_id = v_uid and status in ('going', 'maybe') and checked_in_at is null
   returning on_the_way_eta into v_eta;
  if not found then raise exception 'NOT_ATTENDING'; end if;
  return v_eta;
end;
$$;
revoke execute on function public.set_on_the_way(uuid, int) from public, anon;
grant execute on function public.set_on_the_way(uuid, int) to authenticated;

/** Host assigns Lead / Sweep (one of each; the previous holder becomes a rider). Marshals are a Crew feature (F7.3). */
create or replace function public.set_ride_role(p_event uuid, p_user uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.events where id = p_event and host_id = (select auth.uid()) for update;
  if not found then raise exception 'NOT_HOST'; end if;
  if p_role = 'marshal' then raise exception 'CREW_ONLY'; end if;
  if p_role not in ('rider', 'lead', 'sweep') then raise exception 'BAD_ROLE'; end if;
  if not exists (select 1 from public.event_attendees where event_id = p_event and user_id = p_user and status in ('going', 'maybe')) then
    raise exception 'NOT_ATTENDING';
  end if;
  if p_role in ('lead', 'sweep') then
    update public.event_attendees set role = 'rider' where event_id = p_event and role = p_role and user_id <> p_user;
  end if;
  update public.event_attendees set role = p_role where event_id = p_event and user_id = p_user;
end;
$$;
revoke execute on function public.set_ride_role(uuid, uuid, text) from public, anon;
grant execute on function public.set_ride_role(uuid, uuid, text) to authenticated;

/** Host removes a rider from the ride on the day (they can't re-join on their own). Returns promoted riders. */
create or replace function public.remove_rider(p_event uuid, p_user uuid)
returns uuid[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_host uuid;
  v_cur text;
  v_promoted uuid[] := '{}';
begin
  select host_id into v_host from public.events where id = p_event for update;
  if v_host is null or v_host <> (select auth.uid()) then raise exception 'NOT_HOST'; end if;
  if p_user = v_host then raise exception 'HOST_CANNOT_RSVP'; end if;
  select status into v_cur from public.event_attendees where event_id = p_event and user_id = p_user;
  if v_cur is null then raise exception 'NOT_ATTENDING'; end if;
  update public.event_attendees set status = 'declined', updated_at = now() where event_id = p_event and user_id = p_user;
  if v_cur = 'going' then
    select coalesce(array_agg(x), '{}') into v_promoted from public.promote_waitlist(p_event) as x;
  end if;
  return v_promoted;
end;
$$;
revoke execute on function public.remove_rider(uuid, uuid) from public, anon;
grant execute on function public.remove_rider(uuid, uuid) to authenticated;

/** Start ride: host only, from 15 minutes before the start time. The host counts as checked in. */
create or replace function public.start_ride(p_event uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ev public.events%rowtype;
begin
  select * into v_ev from public.events where id = p_event for update;
  if not found or v_ev.host_id <> (select auth.uid()) then raise exception 'NOT_HOST'; end if;
  if v_ev.status = 'live' then return v_ev.started_at; end if;
  if v_ev.status <> 'published' then raise exception 'EVENT_CLOSED'; end if;
  if now() < v_ev.starts_at - interval '15 minutes' then raise exception 'START_TOO_EARLY'; end if;
  update public.events set status = 'live', started_at = now() where id = p_event;
  update public.event_attendees set checked_in_at = coalesce(checked_in_at, now()), check_in_method = coalesce(check_in_method, 'host')
   where event_id = p_event and user_id = v_ev.host_id;
  return now();
end;
$$;
revoke execute on function public.start_ride(uuid) from public, anon;
grant execute on function public.start_ride(uuid) to authenticated;
