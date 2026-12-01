-- F5.2: one place by id (the detail screen), same columns as pois_nearby without a distance.
create or replace function public.poi_get(p_id uuid)
returns table (id uuid, name text, category text, lat double precision, lng double precision, phone text, address text,
               opening_hours text, source text, verified_at timestamptz, partner_tier text, emergency boolean)
language sql stable security invoker
set search_path = ''
as $$
  select p.id, p.name, p.category, extensions.st_y(p.location::extensions.geometry), extensions.st_x(p.location::extensions.geometry),
         p.phone, p.address, p.opening_hours, p.source, p.verified_at, p.partner_tier, p.emergency
  from public.pois p where p.id = p_id and p.status = 'active';
$$;
grant execute on function public.poi_get(uuid) to authenticated;
revoke execute on function public.poi_get(uuid) from public, anon;
