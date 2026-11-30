-- F4.3: check-in distance / time window / QR freshness / idempotency, roles (one Lead, one Sweep), start ride.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at)
select ('c3000000-0000-4000-8000-00000000000' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       '92000000430' || n, now(), now()
from generate_series(1, 4) n;
-- 1 = host, 2..3 = riders, 4 = outsider

insert into public.events (id, host_id, title, starts_at, meet_lat, meet_lng, meet_label, status) values
  ('ce000000-0000-4000-8000-000000000001', 'c3000000-0000-4000-8000-000000000001', 'Today ride', now() + interval '30 minutes', 33.7000, 73.0500, 'Zero Point', 'draft'),
  ('ce000000-0000-4000-8000-000000000002', 'c3000000-0000-4000-8000-000000000001', 'Next week', now() + interval '7 days', 33.7000, 73.0500, 'Zero Point', 'draft');
update public.events set status = 'published' where id::text like 'ce000000-%';
insert into public.event_attendees (event_id, user_id, status) values
  ('ce000000-0000-4000-8000-000000000001', 'c3000000-0000-4000-8000-000000000002', 'going'),
  ('ce000000-0000-4000-8000-000000000001', 'c3000000-0000-4000-8000-000000000003', 'going'),
  ('ce000000-0000-4000-8000-000000000002', 'c3000000-0000-4000-8000-000000000002', 'going');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c3000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
-- ~1.1 km north
select throws_ok($$ select public.check_in('ce000000-0000-4000-8000-000000000001', 'geofence', null, 33.7100, 73.0500) $$, 'P0001', 'TOO_FAR', 'too far to check in');
select throws_ok($$ select public.check_in('ce000000-0000-4000-8000-000000000002', 'geofence', null, 33.7000, 73.0500) $$, 'P0001', 'CHECKIN_CLOSED', 'a week early is outside the window');
select throws_ok($$ select public.check_in('ce000000-0000-4000-8000-000000000001', 'manual', null, null, null, 'c3000000-0000-4000-8000-000000000003') $$, 'P0001', 'NOT_HOST', 'riders cannot mark others');
select throws_ok($$ select public.checkin_qr_token('ce000000-0000-4000-8000-000000000001') $$, 'P0001', 'NOT_HOST', 'only the host gets the QR code');
select throws_ok($$ select * from public.event_secrets $$, '42501', null, 'the QR secret is unreadable');
select throws_ok($$ select public.checkin_code('ce000000-0000-4000-8000-000000000001', 1) $$, '42501', null, 'codes cannot be computed by riders');
select throws_ok($$ select public.start_ride('ce000000-0000-4000-8000-000000000001') $$, 'P0001', 'NOT_HOST', 'riders cannot start the ride');
-- 100 m north: accepted
select lives_ok($$ select public.check_in('ce000000-0000-4000-8000-000000000001', 'geofence', null, 33.7009, 73.0500) $$, 'inside the geofence checks in');
select is(public.check_in('ce000000-0000-4000-8000-000000000001', 'geofence', null, 34.0, 73.0),
          (select checked_in_at from public.event_attendees where event_id = 'ce000000-0000-4000-8000-000000000001' and user_id = 'c3000000-0000-4000-8000-000000000002'),
          'a second check-in returns the first time');

-- QR: host makes a code, rider 3 uses it
select set_config('request.jwt.claims', '{"sub":"c3000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('t.qr', (select token from public.checkin_qr_token('ce000000-0000-4000-8000-000000000001')), true);
reset role;
select set_config('t.old', 'DOMCHK:ce000000-0000-4000-8000-000000000001:' || m || ':' || public.checkin_code('ce000000-0000-4000-8000-000000000001', m), true)
  from (select floor(extract(epoch from now()) / 60)::bigint - 3 as m) x;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c3000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select throws_ok($$ select public.check_in('ce000000-0000-4000-8000-000000000001', 'qr', current_setting('t.old')) $$, 'P0001', 'CODE_EXPIRED', 'a code older than 2 minutes is refused');
select throws_ok($$ select public.check_in('ce000000-0000-4000-8000-000000000001', 'qr', left(current_setting('t.qr'), -4) || 'zzzz') $$, 'P0001', 'BAD_CODE', 'a forged code is refused');
select throws_ok($$ select public.check_in('ce000000-0000-4000-8000-000000000002', 'qr', current_setting('t.qr')) $$, 'P0001', 'NOT_ATTENDING', 'a code for another ride does not check you in');
select lives_ok($$ select public.check_in('ce000000-0000-4000-8000-000000000001', 'qr', current_setting('t.qr')) $$, 'a fresh host code checks in');

-- outsider
select set_config('request.jwt.claims', '{"sub":"c3000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select throws_ok($$ select public.check_in('ce000000-0000-4000-8000-000000000001', 'geofence', null, 33.7000, 73.0500) $$, 'P0001', 'NOT_ATTENDING', 'outsiders cannot check in');

-- roles
select set_config('request.jwt.claims', '{"sub":"c3000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select lives_ok($$ select public.set_ride_role('ce000000-0000-4000-8000-000000000001', 'c3000000-0000-4000-8000-000000000002', 'lead') $$, 'host assigns a new Lead');
select is((select count(*)::int from public.event_attendees where event_id = 'ce000000-0000-4000-8000-000000000001' and role = 'lead'), 1, 'still exactly one Lead (previous demoted)');
select lives_ok($$ select public.set_ride_role('ce000000-0000-4000-8000-000000000001', 'c3000000-0000-4000-8000-000000000003', 'sweep') $$, 'host assigns Sweep');
select throws_ok($$ select public.set_ride_role('ce000000-0000-4000-8000-000000000001', 'c3000000-0000-4000-8000-000000000003', 'marshal') $$, 'P0001', 'CREW_ONLY', 'marshals need Crew');
select throws_ok($$ select public.start_ride('ce000000-0000-4000-8000-000000000002') $$, 'P0001', 'START_TOO_EARLY', 'cannot start a week early');

-- rider 3 leaves: role and check-in cleared
select set_config('request.jwt.claims', '{"sub":"c3000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select lives_ok($$ select public.rsvp('ce000000-0000-4000-8000-000000000001', 'leave') $$, 'sweep leaves');
reset role;
select is((select role || '/' || coalesce(checked_in_at::text, 'none') from public.event_attendees where event_id = 'ce000000-0000-4000-8000-000000000001' and user_id = 'c3000000-0000-4000-8000-000000000003'),
          'rider/none', 'leaving clears the role and check-in');
update public.events set starts_at = now() + interval '10 minutes' where id = 'ce000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c3000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select lives_ok($$ select public.start_ride('ce000000-0000-4000-8000-000000000001') $$, 'host starts within 15 minutes');
select is((select status from public.events where id = 'ce000000-0000-4000-8000-000000000001'), 'live', 'the ride is live');
select ok((select checked_in_at is not null from public.event_attendees where event_id = 'ce000000-0000-4000-8000-000000000001' and user_id = 'c3000000-0000-4000-8000-000000000001'), 'the host counts as checked in');
reset role;

select * from finish();
rollback;
