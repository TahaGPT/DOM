-- F7.7: Family Beacon. Owner-only, validated input, one live beacon at a time, a single arrival, and no phone numbers kept at all.
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at) values
  ('f7b00000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000007101', now(), now()),
  ('f7b00000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000007102', now(), now());

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f7b00000-0000-4000-8000-000000000001","role":"authenticated"}', true);

-- ── starting ────────────────────────────────────────────────────────────────────────────────────────────────────────
select lives_ok($$ select * from public.start_beacon(35.3, 74.0, 'Naran', '[{"name":"Mom","phone":"+923001234567"},{"name":"Sara"}]', 12) $$, 'a rider starts a beacon');
select is((select recipients::text from public.beacons), '[{"name": "Mom"}, {"name": "Sara"}]', 'only names are kept: a phone number that was sent is dropped, never stored');
select is((select count(*)::int from public.beacons), 1, 'and can read it back');
select is((select token ~ '^[A-Za-z0-9_-]{24}$' from public.beacons), true, 'the link token is long, random and URL-safe');
select is((select expires_at - starts_at from public.beacons), interval '12 hours', 'it lasts 12 hours by default');
select throws_ok($$ select * from public.start_beacon(35.3, 74.0, 'Naran', '[]', 12) $$, 'P0001', 'BAD_RECIPIENTS', 'at least one person is needed');
select throws_ok($$ select * from public.start_beacon(35.3, 74.0, 'Naran', '[{"name":""}]', 12) $$, 'P0001', 'BAD_RECIPIENTS', 'every person needs a name');
select throws_ok($$ select * from public.start_beacon(35.3, 74.0, 'Naran', '[{"name":"A","phone":"+923001111111"},{"name":"B","phone":"+923001111112"},{"name":"C","phone":"+923001111113"},{"name":"D","phone":"+923001111114"},{"name":"E","phone":"+923001111115"},{"name":"F","phone":"+923001111116"}]', 12) $$, 'P0001', 'BAD_RECIPIENTS', 'at most five people');
select throws_ok($$ select * from public.start_beacon(35.3, null, 'Naran', '[{"name":"Mom","phone":"+923001234567"}]', 12) $$, 'P0001', 'BAD_DESTINATION', 'a destination needs both coordinates');
select lives_ok($$ select * from public.start_beacon(null, null, null, '[{"name":"Mom","phone":"+923001234567"}]', 99) $$, 'asking for 99 hours is accepted');
select is((select expires_at - starts_at from public.beacons where stopped_at is null), interval '24 hours', 'but the longest a beacon can last is 24 hours');
select is((select count(*)::int from public.beacons where stopped_at is null and arrived_at is null), 1, 'starting a new beacon ended the old one: only one is live');
select is((select recipients::text from public.beacons where dest_label = 'Naran'), '[{"name": "Mom"}, {"name": "Sara"}]', 'and the ended beacon still lists names only');

-- ── location pings ──────────────────────────────────────────────────────────────────────────────────────────────────
select is(public.beacon_ping((select token from public.beacons where stopped_at is null), 34.9, 73.9, 80, 54.3), true, 'the rider''s phone reports a position and is told the beacon is live');
select is((select last_battery from public.beacons where stopped_at is null), 80, 'it is stored');
select set_config('test.token', (select token from public.beacons where stopped_at is null), true);
select is(public.beacon_ping('not-a-token', 34.9, 73.9, 80, 10), false, 'an unknown token is simply "not live"');

-- ── someone else cannot see it or move it ───────────────────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"f7b00000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*)::int from public.beacons), 0, 'another rider sees no one else''s beacons');
select is(public.beacon_ping(current_setting('test.token'), 1, 1, 1, 1), false, 'and cannot report a position into them, even knowing the token');
select throws_ok($$ insert into public.beacons (user_id, token, expires_at) values ('f7b00000-0000-4000-8000-000000000002', 'x', now() + interval '1 hour') $$, '42501', null, 'beacons cannot be written around the checks');
select is((select count(*)::int from public.my_beacons()), 0, 'history is per rider');

-- ── arrival and ending ──────────────────────────────────────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"f7b00000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select newly from public.beacon_arrived()), true, 'arriving is recorded the first time');
select is((select newly from public.beacon_arrived()), false, 'and a retry does not count as a second arrival');
select is((select count(*)::int from public.beacons where stopped_at is null and arrived_at is null), 0, 'after arriving nothing is live');
select is(public.beacon_ping((select token from public.beacons where arrived_at is not null), 1, 1, 1, 1), false, 'so the phone is told to stop publishing');

select lives_ok($$ select * from public.start_beacon(null, null, null, '[{"name":"Mom","phone":"+923001234567"}]', 2) $$, 'a new beacon with no destination');
select is((select extend_beacon from public.extend_beacon(2) where extend_beacon is not null) > now() + interval '3 hours', true, 'it can be extended by 2 hours');
select lives_ok($$ select public.stop_beacon() $$, 'and stopped');
select is((select count(*)::int from public.my_beacons() where stopped_at is not null), 3, 'history lists the finished ones (names only)');
select lives_ok($$ select public.clear_beacon_history() $$, 'history can be cleared');
select is((select count(*)::int from public.beacons), 0, 'and it is gone');

select * from finish();
rollback;
