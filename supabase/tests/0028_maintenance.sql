-- F6.3: the server does NOT touch the bike odometer when rides are saved (the phone counts its own kilometres).
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) values
  ('f7000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'm1@example.com', now(), now());
insert into public.bikes (id, user_id, make, model, year, fuel_type, tank_litres, odometer_km) values
  ('f7000000-0000-4000-8000-0000000000b1', 'f7000000-0000-4000-8000-000000000001', 'Honda', 'CD70', 2020, 'petrol', 9, 1000);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f7000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into public.activities (client_id, user_id, bike_id, started_at, ended_at, distance_m) values ('f7000000-0000-4000-8000-00000000c001', 'f7000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-0000000000b1', now() - interval '1 hour', now(), 12345);
select is((select odometer_km from public.bikes where id = 'f7000000-0000-4000-8000-0000000000b1'), 1000.0, 'a saved ride leaves the garage odometer as the rider typed it');
select lives_ok($$ update public.bikes set odometer_km = 1500 where id = 'f7000000-0000-4000-8000-0000000000b1' $$, 'the rider can still set the reading in the garage');
reset role;
select is((select count(*)::int from pg_trigger where tgname = 'activities_advance_odometer'), 0, 'the odometer trigger is gone');

select * from finish();
rollback;
