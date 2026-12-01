-- F5.1: places are readable by signed-in riders, writable by nobody but the import job; queries are ordered and bounded.
-- Test data sits at lat 10 / lng 10 (open sea) so seed data never interferes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
values ('f5000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'p@example.com', now(), now());

insert into public.pois (category, name, location, source, source_id, status, emergency) values
  ('fuel', 'Near', extensions.st_setsrid(extensions.st_makepoint(10.01, 10.0), 4326)::extensions.geography, 'osm', 't-near', 'active', false),
  ('fuel', 'Far', extensions.st_setsrid(extensions.st_makepoint(10.05, 10.0), 4326)::extensions.geography, 'osm', 't-far', 'active', false),
  ('fuel', 'Stale', extensions.st_setsrid(extensions.st_makepoint(10.001, 10.0), 4326)::extensions.geography, 'osm', 't-stale', 'stale', false),
  ('fuel', 'Remote', extensions.st_setsrid(extensions.st_makepoint(10.9, 10.0), 4326)::extensions.geography, 'osm', 't-remote', 'active', false),
  ('tyre', 'Tyres', extensions.st_setsrid(extensions.st_makepoint(10.002, 10.0), 4326)::extensions.geography, 'osm', 't-tyre', 'active', false),
  ('hospital', 'Clinic nearer', extensions.st_setsrid(extensions.st_makepoint(10.003, 10.0), 4326)::extensions.geography, 'osm', 't-clinic', 'active', false),
  ('hospital', 'ER farther', extensions.st_setsrid(extensions.st_makepoint(10.03, 10.0), 4326)::extensions.geography, 'osm', 't-er', 'active', true),
  ('police', 'Behind', extensions.st_setsrid(extensions.st_makepoint(10.01, 10.0), 4326)::extensions.geography, 'osm', 'r-behind', 'active', false),
  ('police', 'Ahead', extensions.st_setsrid(extensions.st_makepoint(10.06, 10.0005), 4326)::extensions.geography, 'osm', 'r-ahead', 'active', false),
  ('police', 'Off the road', extensions.st_setsrid(extensions.st_makepoint(10.06, 10.01), 4326)::extensions.geography, 'osm', 'r-off', 'active', false);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f5000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

select is((select array_agg(name order by distance_m) from public.pois_nearby(10, 10, 'fuel', 10, 10)), array['Near','Far'], 'nearest first; stale places and places outside the radius are left out');
select is((select count(*)::int from public.pois_nearby(10, 10, 'fuel', 10, 100)), 3, 'a wider radius brings in the remote one (stale still excluded)');
select is((select count(*)::int from public.pois_nearby(10, 10, 'fuel', 1, 100)), 1, 'the limit is respected');
select is((select name from public.pois_nearby(10, 10, 'tyre', 5, 10)), 'Tyres', 'only the asked category comes back');
select is((select array_agg(name order by distance_m) from public.pois_nearby(10, 10, 'hospital', 5, 10)), array['Clinic nearer','ER farther'], 'distances sort ascending');
select is((select name from public.pois_nearby(10, 10, 'hospital', 5, 10) order by emergency desc limit 1), 'ER farther', 'the emergency hospital is flagged');
select is((select (array_agg(name))[1] from public.pois_nearby(10, 10, 'hospital', 5, 10)), 'ER farther', 'hospitals with an emergency department are listed first even when farther');
select ok((select bearing from public.pois_nearby(10, 10, 'fuel', 1, 10)) between 85 and 95, 'bearing points east for a place to the east');

-- along a west→east road, rider 30% of the way
select is((select array_agg(name) from public.next_poi_along_route('[[10.0,10.0],[10.1,10.0]]'::jsonb, 0.3, 'police', 50, 5)), array['Ahead'], 'only places ahead of the rider and within 300 m of the road');
select ok((select along_m from public.next_poi_along_route('[[10.0,10.0],[10.1,10.0]]'::jsonb, 0.3, 'police', 50, 5)) between 3000 and 3500, 'distance ahead is measured along the road');
select is((select count(*)::int from public.next_poi_along_route('[[10.0,10.0],[10.1,10.0]]'::jsonb, 0.3, 'police', 1, 5)), 0, 'nothing beyond the max-ahead distance');
select throws_ok($$ select * from public.next_poi_along_route('[[10.0,10.0]]'::jsonb, 0, 'fuel') $$, '22023', null, 'a one-point route is refused');

select throws_ok($$ insert into public.pois (category, name, location, source, source_id) values ('fuel', 'Mine', 'POINT(10 10)', 'community', 'x') $$, '42501', null, 'a rider cannot write places directly');

reset role;
set local role anon;
select throws_ok($$ select * from public.pois_nearby(10, 10, 'fuel') $$, '42501', null, 'signed-out visitors cannot query places');

select * from finish();
rollback;
