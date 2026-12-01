-- F6.3: service records, reminders and the fuel log belong to their owner; completed rides advance the odometer.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) values
  ('f7000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'm1@example.com', now(), now()),
  ('f7000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'm2@example.com', now(), now());
insert into public.bikes (id, user_id, make, model, year, fuel_type, tank_litres, odometer_km) values
  ('f7000000-0000-4000-8000-0000000000b1', 'f7000000-0000-4000-8000-000000000001', 'Honda', 'CD70', 2020, 'petrol', 9, 1000),
  ('f7000000-0000-4000-8000-0000000000b2', 'f7000000-0000-4000-8000-000000000002', 'Yamaha', 'YBR', 2021, 'petrol', 10, 500);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f7000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

select lives_ok($$ insert into public.maintenance_records (user_id, bike_id, type, done_on, odometer_km, cost_pkr) values ('f7000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-0000000000b1', 'oil', current_date, 1000, 1500) $$, 'a rider logs a service on their own bike');
select throws_ok($$ insert into public.maintenance_records (user_id, bike_id, type, done_on, odometer_km) values ('f7000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-0000000000b2', 'oil', current_date, 1) $$, '42501', null, 'but not on someone else''s bike');
select throws_ok($$ insert into public.maintenance_records (user_id, bike_id, type, done_on, odometer_km) values ('f7000000-0000-4000-8000-000000000002', 'f7000000-0000-4000-8000-0000000000b1', 'oil', current_date, 1) $$, '42501', null, 'nor as someone else');
select throws_ok($$ insert into public.maintenance_records (user_id, bike_id, type, done_on, odometer_km) values ('f7000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-0000000000b1', 'rocket', current_date, 1) $$, '23514', null, 'unknown service types are refused');
select lives_ok($$ insert into public.maintenance_reminders (user_id, bike_id, type, interval_km, interval_days) values ('f7000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-0000000000b1', 'oil', 1000, 90) $$, 'a reminder interval is saved');
select throws_ok($$ insert into public.maintenance_reminders (user_id, bike_id, type, interval_km, interval_days) values ('f7000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-0000000000b1', 'oil', 500, 30) $$, '23505', null, 'one reminder per type per bike');
select throws_ok($$ insert into public.maintenance_reminders (user_id, bike_id, type) values ('f7000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-0000000000b1', 'chain') $$, '23514', null, 'a reminder needs a distance or a time interval');
select lives_ok($$ insert into public.fuel_logs (user_id, bike_id, filled_on, litres, cost_pkr, odometer_km) values ('f7000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-0000000000b1', current_date, 6.5, 2100, 1100) $$, 'a fuel fill is logged');
select throws_ok($$ insert into public.fuel_logs (user_id, bike_id, filled_on, litres, odometer_km) values ('f7000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-0000000000b1', current_date, 0, 1100) $$, '23514', null, 'zero litres is refused');

select set_config('request.jwt.claims', '{"sub":"f7000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*)::int from public.maintenance_records) + (select count(*)::int from public.maintenance_reminders) + (select count(*)::int from public.fuel_logs), 0, 'another rider sees none of it');
delete from public.maintenance_records;
update public.fuel_logs set litres = 99;

select set_config('request.jwt.claims', '{"sub":"f7000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*)::int from public.maintenance_records) + (select count(*)::int from public.fuel_logs where litres = 6.5), 2, 'and cannot delete or change it');
insert into public.activities (client_id, user_id, bike_id, started_at, ended_at, distance_m) values ('f7000000-0000-4000-8000-00000000c001', 'f7000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-0000000000b1', now() - interval '1 hour', now(), 12345);
select is((select odometer_km from public.bikes where id = 'f7000000-0000-4000-8000-0000000000b1'), 1012.3, 'a recorded ride advances the odometer by its distance');
insert into public.activities (client_id, user_id, bike_id, started_at, ended_at, distance_m, simulated) values ('f7000000-0000-4000-8000-00000000c002', 'f7000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-0000000000b1', now() - interval '1 hour', now(), 50000, true);
select is((select odometer_km from public.bikes where id = 'f7000000-0000-4000-8000-0000000000b1'), 1012.3, 'a simulated ride does not');
reset role;
select public.delete_user_data('f7000000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.maintenance_records where user_id = 'f7000000-0000-4000-8000-000000000001'), 0, 'deleting the account deletes the service history');

select * from finish();
rollback;
