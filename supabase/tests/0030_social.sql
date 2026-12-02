-- F7.1: follows, Revs, blocks. Who sees which ride, who can Rev what, and what a block removes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at) values
  ('f7000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000007001', now(), now()),
  ('f7000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000007002', now(), now()),
  ('f7000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000007003', now(), now()),
  ('f7000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000007004', now(), now());
update public.profiles set onboarded_at = now(), display_name = case id
  when 'f7000000-0000-4000-8000-000000000001' then 'Alice Rider'
  when 'f7000000-0000-4000-8000-000000000002' then 'Bilal Biker'
  when 'f7000000-0000-4000-8000-000000000003' then 'Chaudhry Cruiser'
  else 'Dania Dirt' end
 where id::text like 'f7000000-%';
-- 01 = Alice (viewer), 02 = Bilal (rides), 03 = Chaudhry (stranger), 04 = Dania (shared group ride)

insert into public.activities (id, client_id, user_id, mode, started_at, ended_at, distance_m, visibility, privacy_trim_m, deleted_at, simulated, path) values
  ('f7a00000-0000-4000-8000-000000000001', 'f7c00000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-000000000002', 'solo', now() - interval '1 hour', now(), 20000, 'public', 0, null, false,
     extensions.st_geogfromtext('LINESTRING(73.00 33.70, 73.01 33.71, 73.02 33.72)')),
  ('f7a00000-0000-4000-8000-000000000002', 'f7c00000-0000-4000-8000-000000000002', 'f7000000-0000-4000-8000-000000000002', 'solo', now() - interval '2 hours', now() - interval '1 hour', 10000, 'followers', 0, null, false, null),
  ('f7a00000-0000-4000-8000-000000000003', 'f7c00000-0000-4000-8000-000000000003', 'f7000000-0000-4000-8000-000000000002', 'solo', now() - interval '3 hours', now() - interval '2 hours', 5000, 'private', 0, null, false, null),
  ('f7a00000-0000-4000-8000-000000000004', 'f7c00000-0000-4000-8000-000000000004', 'f7000000-0000-4000-8000-000000000002', 'solo', now() - interval '4 hours', now() - interval '3 hours', 5000, 'public', 0, now(), false, null),
  ('f7a00000-0000-4000-8000-000000000005', 'f7c00000-0000-4000-8000-000000000005', 'f7000000-0000-4000-8000-000000000002', 'solo', now() - interval '5 hours', now() - interval '4 hours', 5000, 'public', 0, null, true, null),
  ('f7a00000-0000-4000-8000-000000000006', 'f7c00000-0000-4000-8000-000000000006', 'f7000000-0000-4000-8000-000000000003', 'solo', now() - interval '1 hour', now(), 7000, 'public', 0, null, false, null),
  ('f7a00000-0000-4000-8000-000000000007', 'f7c00000-0000-4000-8000-000000000007', 'f7000000-0000-4000-8000-000000000001', 'solo', now() - interval '1 hour', now(), 3000, 'public', 0, null, false, null);

-- a group ride Alice, Chaudhry and Dania all joined
insert into public.events (id, host_id, title, starts_at, meet_lat, meet_lng, meet_label)
  values ('f7e00000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-000000000004', 'Sunday run', now() + interval '3 days', 33.7, 73.0, 'Here');
insert into public.event_attendees (event_id, user_id, status) values
  ('f7e00000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-000000000001', 'going'),
  ('f7e00000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-000000000003', 'going'),
  ('f7e00000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-000000000004', 'going')
  on conflict do nothing;

-- ── Alice follows Bilal ─────────────────────────────────────────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f7000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select lives_ok($$ insert into public.follows (follower_id, followee_id) values ('f7000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-000000000002') $$, 'a rider can follow another');
select throws_ok($$ insert into public.follows (follower_id, followee_id) values ('f7000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-000000000001') $$, '23514', null, 'you cannot follow yourself');
select throws_ok($$ insert into public.follows (follower_id, followee_id) values ('f7000000-0000-4000-8000-000000000002', 'f7000000-0000-4000-8000-000000000003') $$, '42501', null, 'you cannot make someone else follow a third rider');
select throws_ok($$ select * from public.ride_cards('everyone') $$, 'P0001', 'BAD_SCOPE', 'an unknown feed scope is refused');

select is((select count(*)::int from public.ride_cards('following')), 2, 'the feed holds Bilal''s public and followers-only rides, not private, deleted or simulated ones');
select is((select route is not null from public.ride_cards('following') where id = 'f7a00000-0000-4000-8000-000000000001'), true, 'a ride with a recorded path carries a route to draw');
select is((select count(*)::int from public.activities where user_id = 'f7000000-0000-4000-8000-000000000002' and not simulated), 2, 'reading rides directly gives the same two');

-- ── Chaudhry is a stranger ──────────────────────────────────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"f7000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*)::int from public.ride_cards('following')), 0, 'a rider who follows nobody has an empty feed');
select is((select count(*)::int from public.activities where user_id = 'f7000000-0000-4000-8000-000000000002' and not simulated), 1, 'a stranger reads only the public ride, not the followers-only one');
select is((select count(*)::int from public.ride_cards('user', 'f7000000-0000-4000-8000-000000000002')), 1, 'a profile page shows a stranger only the public ride');

-- ── Revs ────────────────────────────────────────────────────────────────────────────────────────────────────────────
select throws_ok($$ select * from public.set_rev('f7a00000-0000-4000-8000-000000000002', true) $$, 'P0001', 'NOT_FOUND', 'a stranger cannot Rev a followers-only ride');
select set_config('request.jwt.claims', '{"sub":"f7000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select rev_count from public.set_rev('f7a00000-0000-4000-8000-000000000001', true)), 1, 'Alice Revs Bilal''s ride: count 1');
select is((select rev_count from public.set_rev('f7a00000-0000-4000-8000-000000000001', true)), 1, 'Revving twice still counts once');
select is((select revved from public.ride_cards('following') where id = 'f7a00000-0000-4000-8000-000000000001'), true, 'the card says you Revved it');
select throws_ok($$ select * from public.set_rev('f7a00000-0000-4000-8000-000000000003', true) $$, 'P0001', 'NOT_FOUND', 'a private ride cannot be Revved');
select throws_ok($$ select * from public.set_rev('f7a00000-0000-4000-8000-000000000007', true) $$, 'P0001', 'OWN_RIDE', 'you cannot Rev your own ride');
select throws_ok($$ insert into public.revs (activity_id, user_id) values ('f7a00000-0000-4000-8000-000000000006', 'f7000000-0000-4000-8000-000000000001') $$, '42501', null, 'Revs cannot be written around the checks');
select set_config('request.jwt.claims', '{"sub":"f7000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*)::int from public.revs), 0, 'a stranger sees no one else''s Revs');
select set_config('request.jwt.claims', '{"sub":"f7000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*)::int from public.revs where activity_id = 'f7a00000-0000-4000-8000-000000000001'), 1, 'the ride''s owner sees who Revved it');
select is((select count(*)::int from public.social_activity() where kind = 'follower'), 1, 'Bilal sees a new follower');
select is((select others from public.social_activity() where kind = 'revs'), 0, 'and one Rev on his ride (batched: no one else yet)');

-- ── profile, search, suggestions ────────────────────────────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"f7000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select follower_count from public.rider_profile('f7000000-0000-4000-8000-000000000002')), 1, 'Bilal has 1 follower');
select is((select i_follow from public.rider_profile('f7000000-0000-4000-8000-000000000002')), true, 'and Alice knows she follows him');
select is((select ride_count from public.rider_profile('f7000000-0000-4000-8000-000000000002')), 2, 'his ride count only includes rides Alice may see');
select is((select display_name from public.find_riders('bil')), 'Bilal Biker', 'search finds a rider by part of the name');
select is((select count(*)::int from public.find_riders('b')), 0, 'a one-letter search returns nothing');
select is((select count(*)::int from public.find_riders('%')), 0, 'wildcards are not patterns');
select is((select count(*)::int from public.suggested_riders()), 2, 'riders from a shared group ride are suggested');
select is((select rev_count from public.set_rev('f7a00000-0000-4000-8000-000000000001', false)), 0, 'removing a Rev brings the count back to 0');

-- ── blocking ────────────────────────────────────────────────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"f7000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select lives_ok($$ insert into public.blocks (blocker_id, blocked_id) values ('f7000000-0000-4000-8000-000000000002', 'f7000000-0000-4000-8000-000000000001') $$, 'Bilal blocks Alice');
reset role;
select is((select count(*)::int from public.follows where follower_id = 'f7000000-0000-4000-8000-000000000001' and followee_id = 'f7000000-0000-4000-8000-000000000002'), 0, 'a block ends the follow');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f7000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*)::int from public.activities where user_id = 'f7000000-0000-4000-8000-000000000002'), 0, 'a blocked rider can no longer read even public rides');
select throws_ok($$ insert into public.follows (follower_id, followee_id) values ('f7000000-0000-4000-8000-000000000001', 'f7000000-0000-4000-8000-000000000002') $$, '42501', null, 'and cannot follow again');
select is((select count(*)::int from public.rider_profile('f7000000-0000-4000-8000-000000000002')), 0, 'the blocker''s page looks like it does not exist');
select is((select count(*)::int from public.find_riders('bil')), 0, 'and does not appear in search');
select set_config('request.jwt.claims', '{"sub":"f7000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select blocked_by_me from public.rider_profile('f7000000-0000-4000-8000-000000000001')), true, 'the blocker still sees the page, marked blocked');
select lives_ok($$ delete from public.blocks where blocker_id = 'f7000000-0000-4000-8000-000000000002' $$, 'unblocking works');

select * from finish();
rollback;
