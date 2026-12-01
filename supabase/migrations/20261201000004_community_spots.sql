-- F5.3 — community spots (riders add places no map has), confirm / closed reports, and open/closed check-ins for any place.
alter table public.pois
  add column created_by uuid references auth.users (id) on delete set null,
  add column note text check (note is null or char_length(note) <= 140),
  add column confirm_count int not null default 0,
  add column last_confirmed_at timestamptz;

create table public.community_spot_reports (
  id uuid primary key default gen_random_uuid(),
  poi_id uuid not null references public.pois (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('confirm', 'closed', 'wrong_location')),
  day date not null default (now() at time zone 'utc')::date,
  created_at timestamptz not null default now(),
  unique (poi_id, user_id, kind, day)
);
create index community_spot_reports_poi_idx on public.community_spot_reports (poi_id, kind, created_at);
alter table public.community_spot_reports enable row level security;
create policy reports_own_read on public.community_spot_reports for select to authenticated using (user_id = auth.uid());

create table public.place_checkins (
  id uuid primary key default gen_random_uuid(),
  poi_id uuid not null references public.pois (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  state text not null check (state in ('open', 'closed')),
  created_at timestamptz not null default now()
);
create index place_checkins_poi_idx on public.place_checkins (poi_id, created_at desc);
alter table public.place_checkins enable row level security;
create policy checkins_own_read on public.place_checkins for select to authenticated using (user_id = auth.uid());

-- small blocklist (English + Roman Urdu); the real defence is rate limit + reports + manual review
create or replace function public.spot_text_ok(p_text text) returns boolean
language sql immutable set search_path = ''
as $$
  select p_text is null or p_text !~* '(fuck|shit|bitch|asshole|bastard|harami|kutta|kamina|chutiya|bhenchod|madarchod|randi)';
$$;

create or replace function public.community_duplicates(p_lat double precision, p_lng double precision, p_category text)
returns table (id uuid, name text, source text, distance_m double precision)
language sql stable security invoker set search_path = ''
as $$
  select p.id, p.name, p.source, extensions.st_distance(p.location, here.g)
  from public.pois p, (select extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography as g) here
  where p.category = p_category and p.status = 'active' and extensions.st_dwithin(p.location, here.g, 40)
  order by 4 limit 5;
$$;

create or replace function public.add_community_spot(
  p_category text, p_name text, p_lat double precision, p_lng double precision,
  p_phone text default null, p_note text default null, p_hours text default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); new_id uuid; name_clean text := btrim(p_name);
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = '42501'; end if;
  if p_category not in ('fuel', 'ev', 'mechanic', 'tyre') then raise exception 'BAD_CATEGORY' using errcode = '22023'; end if;
  if name_clean is null or char_length(name_clean) < 2 or char_length(name_clean) > 80 then raise exception 'BAD_NAME' using errcode = '22023'; end if;
  if p_lat not between -90 and 90 or p_lng not between -180 and 180 then raise exception 'BAD_LOCATION' using errcode = '22023'; end if;
  if not (public.spot_text_ok(name_clean) and public.spot_text_ok(p_note)) then raise exception 'NOT_ALLOWED_TEXT' using errcode = '22023'; end if;
  if (select count(*) from public.pois where created_by = uid and source = 'community' and created_at > now() - interval '1 day') >= 5 then
    raise exception 'RATE_LIMITED' using errcode = '54000';
  end if;
  insert into public.pois (category, name, phone, note, opening_hours, location, source, source_id, created_by, status, verified_at)
  values (p_category, name_clean, nullif(btrim(p_phone), ''), nullif(btrim(p_note), ''), nullif(btrim(p_hours), ''),
          extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography, 'community', gen_random_uuid()::text, uid, 'active', now())
  returning id into new_id;
  return new_id;
end $$;

-- confirm / closed / wrong_location on a community spot. Own spots cannot be confirmed. Three distinct "closed" in 30 days hides it.
create or replace function public.report_place(p_poi uuid, p_kind text) returns void
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); spot public.pois%rowtype;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = '42501'; end if;
  select * into spot from public.pois where id = p_poi and source = 'community' and status = 'active';
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if spot.created_by = uid then raise exception 'OWN_SPOT' using errcode = '42501'; end if;
  insert into public.community_spot_reports (poi_id, user_id, kind) values (p_poi, uid, p_kind) on conflict do nothing;
  update public.pois set
    confirm_count = (select count(distinct user_id) from public.community_spot_reports where poi_id = p_poi and kind = 'confirm' and created_at > now() - interval '90 days'),
    last_confirmed_at = (select max(created_at) from public.community_spot_reports where poi_id = p_poi and kind = 'confirm')
  where id = p_poi;
  if (select count(distinct user_id) from public.community_spot_reports where poi_id = p_poi and kind = 'closed' and created_at > now() - interval '30 days') >= 3 then
    update public.pois set status = 'closed' where id = p_poi;
  end if;
end $$;

-- "Open now ✓" / "Closed" from a rider standing within 150 m; one per rider per place per hour
create or replace function public.check_in_place(p_poi uuid, p_state text, p_lat double precision, p_lng double precision) returns void
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = '42501'; end if;
  if p_state not in ('open', 'closed') then raise exception 'BAD_STATE' using errcode = '22023'; end if;
  if not exists (select 1 from public.pois p where p.id = p_poi and p.status = 'active'
                 and extensions.st_dwithin(p.location, extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography, 150)) then
    raise exception 'TOO_FAR' using errcode = '22023';
  end if;
  if exists (select 1 from public.place_checkins where poi_id = p_poi and user_id = uid and created_at > now() - interval '1 hour') then
    raise exception 'ALREADY_CHECKED_IN' using errcode = '54000';
  end if;
  insert into public.place_checkins (poi_id, user_id, state) values (p_poi, uid, p_state);
end $$;

-- the list queries now also say how trusted a place is and what riders reported in the last 3 hours
drop function public.pois_nearby(double precision, double precision, text, int, double precision);
drop function public.poi_get(uuid);

create or replace function public.pois_nearby(
  p_lat double precision, p_lng double precision, p_category text,
  p_limit int default 10, p_radius_km double precision default 10
) returns table (
  id uuid, name text, category text, distance_m double precision, bearing double precision,
  lat double precision, lng double precision, phone text, address text, opening_hours text,
  source text, verified_at timestamptz, partner_tier text, emergency boolean,
  note text, confirm_count int, last_confirmed_at timestamptz, mine boolean, checkin_state text, checkin_at timestamptz
)
language sql stable security invoker set search_path = ''
as $$
  with here as (select extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography as g)
  select p.id, p.name, p.category,
         extensions.st_distance(p.location, here.g),
         degrees(extensions.st_azimuth(here.g, p.location)),
         extensions.st_y(p.location::extensions.geometry), extensions.st_x(p.location::extensions.geometry),
         p.phone, p.address, p.opening_hours, p.source, p.verified_at, p.partner_tier, p.emergency,
         p.note, p.confirm_count, p.last_confirmed_at, (p.created_by = auth.uid()), c.state, c.created_at
  from public.pois p
  cross join here
  left join lateral (select ci.state, ci.created_at from public.place_checkins ci where ci.poi_id = p.id and ci.created_at > now() - interval '3 hours' order by ci.created_at desc limit 1) c on true
  where p.category = p_category and p.status = 'active'
    and extensions.st_dwithin(p.location, here.g, least(greatest(p_radius_km, 0.1), 200) * 1000)
    and p_lat between -90 and 90 and p_lng between -180 and 180
  order by (case when p.category = 'hospital' and p.emergency then 0 else 1 end), p.location operator(extensions.<->) here.g
  limit least(greatest(p_limit, 1), 50);
$$;

create or replace function public.poi_get(p_id uuid)
returns table (id uuid, name text, category text, lat double precision, lng double precision, phone text, address text,
               opening_hours text, source text, verified_at timestamptz, partner_tier text, emergency boolean,
               note text, confirm_count int, last_confirmed_at timestamptz, mine boolean, checkin_state text, checkin_at timestamptz)
language sql stable security invoker set search_path = ''
as $$
  select p.id, p.name, p.category, extensions.st_y(p.location::extensions.geometry), extensions.st_x(p.location::extensions.geometry),
         p.phone, p.address, p.opening_hours, p.source, p.verified_at, p.partner_tier, p.emergency,
         p.note, p.confirm_count, p.last_confirmed_at, (p.created_by = auth.uid()), c.state, c.created_at
  from public.pois p
  left join lateral (select ci.state, ci.created_at from public.place_checkins ci where ci.poi_id = p.id and ci.created_at > now() - interval '3 hours' order by ci.created_at desc limit 1) c on true
  where p.id = p_id and p.status = 'active';
$$;

-- contributions count for the profile ("Added 4 spots")
create or replace function public.my_spot_count() returns int
language sql stable security invoker set search_path = ''
as $$ select count(*)::int from public.pois where created_by = auth.uid() and source = 'community' and status <> 'closed'; $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.pois_nearby(double precision, double precision, text, int, double precision)', 'public.poi_get(uuid)',
    'public.community_duplicates(double precision, double precision, text)',
    'public.add_community_spot(text, text, double precision, double precision, text, text, text)',
    'public.report_place(uuid, text)', 'public.check_in_place(uuid, text, double precision, double precision)', 'public.my_spot_count()']
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

create or replace function public.delete_user_data(target uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.community_spot_reports where user_id = target;
  delete from public.place_checkins where user_id = target;
  update public.pois set created_by = null where created_by = target;  -- the spot stays, its author is forgotten
  delete from public.convoy_sessions where user_id = target;
  delete from public.event_attendees where user_id = target;
  delete from public.events where host_id = target;
  delete from public.rescue_tag_scans where tag_id in (select id from public.rescue_tags where rider_id = target);
  delete from public.rescue_tags where rider_id = target;
  delete from public.help_request_recipients where request_id in (select id from public.help_requests where rider_id = target);
  delete from public.help_requests where rider_id = target;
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
