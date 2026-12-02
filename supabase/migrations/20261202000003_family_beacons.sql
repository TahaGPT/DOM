-- F7.7 — Family Beacon: everyday "watch my ride" sharing with chosen people, and a "reached safely" message on arrival.
-- Separate from emergency live tracking (live_tracks, tied to an incident): a beacon never raises an SOS and never replaces one.

create table public.beacons (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  token          text not null unique,
  dest_lat       double precision check (dest_lat between -90 and 90),
  dest_lng       double precision check (dest_lng between -180 and 180),
  dest_label     text check (char_length(dest_label) <= 80),
  -- [{ "name": "Mom", "phone": "+923001234567" }]; phones are kept only until the beacon ends (then removed: see stop_beacon)
  recipients     jsonb not null default '[]'::jsonb check (jsonb_typeof(recipients) = 'array' and jsonb_array_length(recipients) <= 5),
  starts_at      timestamptz not null default now(),
  expires_at     timestamptz not null,
  arrived_at     timestamptz,
  stopped_at     timestamptz,
  arrival_sms_at timestamptz,
  last_lat       double precision,
  last_lng       double precision,
  last_battery   integer check (last_battery between 0 and 100),
  last_speed_kmh numeric(5, 1),
  last_seen_at   timestamptz,
  created_at     timestamptz not null default now(),
  constraint beacons_destination_pair check ((dest_lat is null) = (dest_lng is null)),
  constraint beacons_expiry_after_start check (expires_at > starts_at)
);
create index beacons_user_idx on public.beacons (user_id, created_at desc);
-- one live beacon per rider
create unique index beacons_one_active_idx on public.beacons (user_id) where stopped_at is null and arrived_at is null;

alter table public.beacons enable row level security;
create policy "beacons: owner reads" on public.beacons for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.beacons from anon, authenticated;
grant select on public.beacons to authenticated;
comment on table public.beacons is 'Family Beacon (F7.7). Written only through the functions below; the public page reads through the beacon-track Edge Function by token.';

-- ── start ───────────────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.start_beacon(p_dest_lat double precision, p_dest_lng double precision, p_dest_label text, p_recipients jsonb, p_hours integer default 12)
returns table (id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  hours integer := least(24, greatest(1, coalesce(p_hours, 12)));
  clean jsonb;
  tok text;
begin
  if me is null then raise exception 'NOT_SIGNED_IN' using errcode = '28000'; end if;
  if (p_dest_lat is null) <> (p_dest_lng is null) then raise exception 'BAD_DESTINATION' using errcode = 'P0001'; end if;
  if p_recipients is null or jsonb_typeof(p_recipients) <> 'array' or jsonb_array_length(p_recipients) not between 1 and 5 then
    raise exception 'BAD_RECIPIENTS' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_recipients) e
     where coalesce(e ->> 'phone', '') !~ '^\+[1-9][0-9]{7,14}$' or char_length(trim(coalesce(e ->> 'name', ''))) not between 1 and 40
  ) then raise exception 'BAD_RECIPIENTS' using errcode = 'P0001'; end if;
  -- keep only the two fields we need
  select jsonb_agg(jsonb_build_object('name', trim(e ->> 'name'), 'phone', e ->> 'phone')) into clean from jsonb_array_elements(p_recipients) e;

  -- starting a new beacon ends the old one
  update public.beacons b set stopped_at = now(),
         recipients = (select coalesce(jsonb_agg(jsonb_build_object('name', r ->> 'name')), '[]'::jsonb) from jsonb_array_elements(b.recipients) r)
   where b.user_id = me and b.stopped_at is null and b.arrived_at is null;

  tok := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=', '-_');
  return query
    insert into public.beacons as nb (user_id, token, dest_lat, dest_lng, dest_label, recipients, expires_at)
    values (me, tok, p_dest_lat, p_dest_lng, nullif(trim(p_dest_label), ''), clean, now() + make_interval(hours => hours))
    returning nb.id, nb.token, nb.expires_at;
end;
$$;

-- ── the phone reports where the rider is; the answer says whether the beacon is still live (false = stop publishing) ─────
create or replace function public.beacon_ping(p_token text, p_lat double precision, p_lng double precision, p_battery integer, p_speed_kmh numeric)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if (select auth.uid()) is null then raise exception 'NOT_SIGNED_IN' using errcode = '28000'; end if;
  update public.beacons set last_lat = p_lat, last_lng = p_lng, last_battery = least(100, greatest(0, p_battery)),
         last_speed_kmh = least(999, greatest(0, p_speed_kmh)), last_seen_at = now()
   where token = p_token and user_id = (select auth.uid()) and stopped_at is null and arrived_at is null and expires_at > now();
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

-- ── stop / extend / arrived ─────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.stop_beacon()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.beacons b set stopped_at = now(),
         recipients = (select coalesce(jsonb_agg(jsonb_build_object('name', r ->> 'name')), '[]'::jsonb) from jsonb_array_elements(b.recipients) r)
   where b.user_id = (select auth.uid()) and b.stopped_at is null and b.arrived_at is null
$$;

create or replace function public.extend_beacon(p_hours integer)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  t timestamptz;
begin
  update public.beacons b set expires_at = least(b.starts_at + interval '24 hours', greatest(b.expires_at, now()) + make_interval(hours => least(12, greatest(1, coalesce(p_hours, 2)))))
   where b.user_id = (select auth.uid()) and b.stopped_at is null and b.arrived_at is null
   returning b.expires_at into t;
  return t;
end;
$$;

-- Marks the live beacon as arrived and ended. `newly` is true only the first time, so the "reached safely" message goes out once.
create or replace function public.beacon_arrived()
returns table (id uuid, newly boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  bid uuid;
begin
  update public.beacons b set arrived_at = now(), stopped_at = now()
   where b.user_id = (select auth.uid()) and b.stopped_at is null and b.arrived_at is null
   returning b.id into bid;
  if bid is not null then return query select bid, true; return; end if;
  -- already arrived (a retry): report the latest one without claiming it again
  return query select b.id, false from public.beacons b where b.user_id = (select auth.uid()) and b.arrived_at is not null order by b.arrived_at desc limit 1;
end;
$$;

-- ── history ─────────────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.my_beacons()
returns table (id uuid, dest_label text, recipient_names text[], starts_at timestamptz, expires_at timestamptz, arrived_at timestamptz, stopped_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.dest_label, array(select r ->> 'name' from jsonb_array_elements(b.recipients) r), b.starts_at, b.expires_at, b.arrived_at, b.stopped_at
    from public.beacons b where b.user_id = (select auth.uid()) order by b.created_at desc limit 20
$$;

create or replace function public.clear_beacon_history()
returns void
language sql
security definer
set search_path = ''
as $$ delete from public.beacons where user_id = (select auth.uid()) and (stopped_at is not null or arrived_at is not null or expires_at <= now()) $$;

revoke execute on function
  public.start_beacon(double precision, double precision, text, jsonb, integer), public.beacon_ping(text, double precision, double precision, integer, numeric),
  public.stop_beacon(), public.extend_beacon(integer), public.beacon_arrived(), public.my_beacons(), public.clear_beacon_history()
  from public, anon;
grant execute on function
  public.start_beacon(double precision, double precision, text, jsonb, integer), public.beacon_ping(text, double precision, double precision, integer, numeric),
  public.stop_beacon(), public.extend_beacon(integer), public.beacon_arrived(), public.my_beacons(), public.clear_beacon_history()
  to authenticated;
