-- F5.1 — places database: petrol pumps, mechanics, tyre shops, EV chargers, hospitals, police.
-- Filled by tools/poi-import (OSM + Foursquare) with the service role; riders can only read active rows.
-- Honest data: every row keeps where it came from and when it was last verified.
create extension if not exists pg_trgm with schema extensions;

create table public.pois (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('fuel', 'ev', 'mechanic', 'tyre', 'hospital', 'police')),
  name text not null check (char_length(name) between 1 and 120),
  phone text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  address text check (address is null or char_length(address) <= 200),
  opening_hours text check (opening_hours is null or char_length(opening_hours) <= 300),
  location extensions.geography(Point, 4326) not null,
  source text not null check (source in ('osm', 'fsq', 'community', 'partner', 'seed')),
  source_id text not null,
  verified_at timestamptz not null default now(),
  status text not null default 'active' check (status in ('active', 'stale', 'closed')),
  emergency boolean not null default false,       -- hospitals with an emergency department rank first
  partner_tier text check (partner_tier is null or source = 'partner'),
  created_at timestamptz not null default now(),
  unique (source, source_id)
);
create index pois_location_idx on public.pois using gist (location);
create index pois_category_status_idx on public.pois (category, status);
create index pois_name_trgm_idx on public.pois using gin (name extensions.gin_trgm_ops);

alter table public.pois enable row level security;
create policy pois_read on public.pois for select to authenticated using (status = 'active');
-- no insert/update/delete policies: only the import job (service role) and F5.3's security-definer RPCs write.

create table public.poi_import_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  source text not null,
  inserted int not null default 0,
  updated int not null default 0,
  marked_stale int not null default 0,
  note text
);
alter table public.poi_import_runs enable row level security; -- service role only

-- nearest N of one category. Hospitals with an emergency department come first, then by distance.
create or replace function public.pois_nearby(
  p_lat double precision, p_lng double precision, p_category text,
  p_limit int default 10, p_radius_km double precision default 10
) returns table (
  id uuid, name text, category text, distance_m double precision, bearing double precision,
  lat double precision, lng double precision, phone text, address text, opening_hours text,
  source text, verified_at timestamptz, partner_tier text, emergency boolean
)
language sql stable security invoker
set search_path = ''
as $$
  with here as (select extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography as g)
  select p.id, p.name, p.category,
         extensions.st_distance(p.location, here.g),
         degrees(extensions.st_azimuth(here.g, p.location)),
         extensions.st_y(p.location::extensions.geometry), extensions.st_x(p.location::extensions.geometry),
         p.phone, p.address, p.opening_hours, p.source, p.verified_at, p.partner_tier, p.emergency
  from public.pois p, here
  where p.category = p_category and p.status = 'active'
    and extensions.st_dwithin(p.location, here.g, least(greatest(p_radius_km, 0.1), 200) * 1000)
    and p_lat between -90 and 90 and p_lng between -180 and 180
  order by (case when p.category = 'hospital' and p.emergency then 0 else 1 end), p.location operator(extensions.<->) here.g
  limit least(greatest(p_limit, 1), 50);
$$;

-- next places AHEAD on a route. p_route is a GeoJSON-style [[lng,lat],...] array; p_from is how far along (0..1) the rider is.
create or replace function public.next_poi_along_route(
  p_route jsonb, p_from double precision, p_category text,
  p_max_ahead_km double precision default 50, p_limit int default 5
) returns table (id uuid, name text, category text, along_m double precision, off_route_m double precision,
                 lat double precision, lng double precision, phone text, source text, verified_at timestamptz)
language plpgsql stable security invoker
set search_path = ''
as $$
declare
  line extensions.geography;
  total double precision;
begin
  if jsonb_typeof(p_route) <> 'array' or jsonb_array_length(p_route) < 2 or jsonb_array_length(p_route) > 5000 then
    raise exception 'BAD_ROUTE' using errcode = '22023';
  end if;
  line := extensions.st_setsrid(extensions.st_geomfromgeojson(jsonb_build_object('type', 'LineString', 'coordinates', p_route)::text), 4326)::extensions.geography;
  total := extensions.st_length(line);
  return query
  select p.id, p.name, p.category,
         (extensions.st_linelocatepoint(line::extensions.geometry, p.location::extensions.geometry) * total) - (greatest(0, least(1, p_from)) * total),
         extensions.st_distance(p.location, line),
         extensions.st_y(p.location::extensions.geometry), extensions.st_x(p.location::extensions.geometry),
         p.phone, p.source, p.verified_at
  from public.pois p
  where p.category = p_category and p.status = 'active'
    and extensions.st_dwithin(p.location, line, 300)
    and extensions.st_linelocatepoint(line::extensions.geometry, p.location::extensions.geometry) > greatest(0, least(1, p_from))
    and (extensions.st_linelocatepoint(line::extensions.geometry, p.location::extensions.geometry) - greatest(0, least(1, p_from))) * total <= p_max_ahead_km * 1000
  order by 4 limit least(greatest(p_limit, 1), 20);
end $$;

-- every active place in a box, for offline packs (F7.6)
create or replace function public.pois_bbox(p_min_lng double precision, p_min_lat double precision, p_max_lng double precision, p_max_lat double precision, p_categories text[] default null)
returns table (id uuid, name text, category text, lat double precision, lng double precision, phone text, opening_hours text, source text, verified_at timestamptz)
language sql stable security invoker
set search_path = ''
as $$
  select p.id, p.name, p.category, extensions.st_y(p.location::extensions.geometry), extensions.st_x(p.location::extensions.geometry),
         p.phone, p.opening_hours, p.source, p.verified_at
  from public.pois p
  where p.status = 'active' and (p_categories is null or p.category = any (p_categories))
    and p.location operator(extensions.&&) extensions.st_makeenvelope(p_min_lng, p_min_lat, p_max_lng, p_max_lat, 4326)::extensions.geography
  limit 2000;
$$;

grant execute on function public.pois_nearby(double precision, double precision, text, int, double precision) to authenticated;
grant execute on function public.next_poi_along_route(jsonb, double precision, text, double precision, int) to authenticated;
grant execute on function public.pois_bbox(double precision, double precision, double precision, double precision, text[]) to authenticated;
revoke execute on function public.pois_nearby(double precision, double precision, text, int, double precision) from anon, public;
revoke execute on function public.next_poi_along_route(jsonb, double precision, text, double precision, int) from anon, public;
revoke execute on function public.pois_bbox(double precision, double precision, double precision, double precision, text[]) from anon, public;

-- used by the import job: places of one source inside the imported area that were not seen again become stale
create or replace function public.poi_mark_stale(p_source text, p_before timestamptz, p_min_lng double precision, p_min_lat double precision, p_max_lng double precision, p_max_lat double precision)
returns int
language plpgsql security definer
set search_path = ''
as $$
declare n int;
begin
  update public.pois set status = 'stale'
  where source = p_source and status = 'active' and verified_at < p_before
    and location operator(extensions.&&) extensions.st_makeenvelope(p_min_lng, p_min_lat, p_max_lng, p_max_lat, 4326)::extensions.geography;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.poi_mark_stale(text, timestamptz, double precision, double precision, double precision, double precision) from public, anon, authenticated;
