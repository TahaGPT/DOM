-- F6.3: completed rides advance the bike odometer (service history itself lives on the phone, so nothing else to test here).
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) values
  ('f7000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'm1@example.com', now(), now()),
  ('f7000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'm2@example.com', now(), now());
insert into public.bikes (id, user_id, make, model, year, fuel_type, tank_litres, odometer_km) values
  ('f7000000-0000-4000-8000-0000000000b1', 'f7000000-0000-4000-8000-000000000001', 'Honda', 'CD70', 2020, 'petrol', 9, 1000),
  ('f7000000-0000-4000-8000-0000000000b2', 'f7000000-0000-4000-8000-000000000002', 'Yamaha', 'YBR', 2021, 'petrol', 10, 500);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f7000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into public.activities (client_id, user_id, bike_id, started_at, ended_at, distance_m) values ('f7000000-0000-4000-8000-00000000c001', 'f7000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-0000000000b1', now() - interval '1 hour', now(), 12345);
select is((select odometer_km from public.bikes where id = 'f7000000-0000-4000-8000-0000000000b1'), 1012.3, 'a recorded ride advances the odometer by its distance');
insert into public.activities (client_id, user_id, bike_id, started_at, ended_at, distance_m, simulated) values ('f7000000-0000-4000-8000-00000000c002', 'f7000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-0000000000b1', now() - interval '1 hour', now(), 50000, true);
select is((select odometer_km from public.bikes where id = 'f7000000-0000-4000-8000-0000000000b1'), 1012.3, 'a simulated ride does not');
insert into public.activities (client_id, user_id, bike_id, started_at, ended_at, distance_m) values ('f7000000-0000-4000-8000-00000000c003', 'f7000000-0000-4000-8000-000000000001', null, now() - interval '1 hour', now(), 5000);
select is((select odometer_km from public.bikes where id = 'f7000000-0000-4000-8000-0000000000b1'), 1012.3, 'a ride with no bike changes nothing');
select lives_ok($$ insert into public.activities (client_id, user_id, bike_id, started_at, ended_at, distance_m) values ('f7000000-0000-4000-8000-00000000c004', 'f7000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-0000000000b2', now() - interval '1 hour', now(), 7000) $$, 'a ride tagged with someone else''s bike is stored');
reset role;
select is((select odometer_km from public.bikes where id = 'f7000000-0000-4000-8000-0000000000b2'), 500.0, 'a ride can never advance someone else''s bike');

select * from finish();
rollback;
