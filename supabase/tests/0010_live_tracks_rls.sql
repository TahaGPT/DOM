-- F3.5: live_tracks is unreadable by anon and other riders; only owner or service_role (Edge Function).
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at)
values ('11111111-1111-1111-1111-111111111191', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000091', now(), now()),
       ('22222222-2222-2222-2222-222222222292', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000092', now(), now());

insert into public.incidents (id, user_id, type, status)
values ('dddddddd-dddd-dddd-dddd-ddddddddddd1', '11111111-1111-1111-1111-111111111191', 'crash', 'dispatched');

insert into public.live_tracks (incident_id, user_id, token, expires_at)
values ('dddddddd-dddd-dddd-dddd-ddddddddddd1', '11111111-1111-1111-1111-111111111191', 'tok_secret_22chars_001', now() + interval '2 hours');

-- 1. Anon cannot read live_tracks directly
set local role anon;
select throws_ok($$ select * from public.live_tracks $$, '42501', null, 'anon cannot read live_tracks directly');
reset role;

-- 2. Another authenticated rider cannot see Alice's live_track
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222292","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.live_tracks where token = 'tok_secret_22chars_001'),
  0,
  'other authenticated user cannot see alices live_track'
);

-- 3. Alice can read her own live_track
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111191","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.live_tracks where token = 'tok_secret_22chars_001'),
  1,
  'owner can read own live_track'
);

-- 4. The owner may report position/battery, but seen/reply/expiry are server-owned (review fix 2026-11-29)
select lives_ok($$
  update public.live_tracks
  set last_lat = 33.7, last_lng = 73.1, last_battery = 41, last_seen_at = now()
  where token = 'tok_secret_22chars_001'
$$, 'owner can update position and battery');
select throws_ok($$
  update public.live_tracks set seen_at = now(), reply_status = 'on_my_way' where token = 'tok_secret_22chars_001'
$$, '42501', null, 'owner cannot fake seen/reply');
select throws_ok($$
  update public.live_tracks set expires_at = now() + interval '30 days' where token = 'tok_secret_22chars_001'
$$, '42501', null, 'owner cannot extend the 2-hour expiry');

select * from finish();
rollback;

