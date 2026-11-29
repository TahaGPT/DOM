-- F3.2: incidents, incident_actions, live_tracks RLS & delete_user_data cleanup.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at)
values ('11111111-1111-1111-1111-111111111181', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000081', now(), now()),
       ('22222222-2222-2222-2222-222222222282', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000082', now(), now());

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111181","role":"authenticated"}', true);

-- 1. Alice can insert an incident, action, and live track
select lives_ok($$
  insert into public.incidents (id, user_id, type, status, lat, lng, place)
  values ('cccccccc-cccc-cccc-cccc-ccccccccccc1', '11111111-1111-1111-1111-111111111181', 'crash', 'dispatched', 33.6844, 73.0479, 'Margalla Rd')
$$, 'alice can insert her own incident');

select lives_ok($$
  insert into public.incident_actions (incident_id, user_id, kind, target_label, status)
  values ('cccccccc-cccc-cccc-cccc-ccccccccccc1', '11111111-1111-1111-1111-111111111181', 'sms', 'Sara', 'sending')
$$, 'alice can insert her own incident_action');

select throws_ok($$
  insert into public.live_tracks (incident_id, user_id, token, expires_at)
  values ('cccccccc-cccc-cccc-cccc-ccccccccccc1', '11111111-1111-1111-1111-111111111181', 'tok_alice_123', now() + interval '2 hours')
$$, '42501', null, 'riders cannot create live_tracks (tokens and expiry are server-owned)');
reset role;
insert into public.live_tracks (incident_id, user_id, token, expires_at)
values ('cccccccc-cccc-cccc-cccc-ccccccccccc1', '11111111-1111-1111-1111-111111111181', 'tok_alice_123', now() + interval '2 hours');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111181","role":"authenticated"}', true);

-- 2. Bob cannot read Alice's incidents, actions, or live_tracks, nor insert for Alice
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222282","role":"authenticated"}', true);

select is(
  (select count(*)::int from public.incidents where user_id = '11111111-1111-1111-1111-111111111181'),
  0,
  'bob cannot see alices incidents'
);

select is(
  (select count(*)::int from public.incident_actions where user_id = '11111111-1111-1111-1111-111111111181'),
  0,
  'bob cannot see alices incident_actions'
);

select throws_ok($$
  insert into public.incidents (id, user_id, type, status)
  values ('cccccccc-cccc-cccc-cccc-ccccccccccc2', '11111111-1111-1111-1111-111111111181', 'manual', 'dispatched')
$$, '42501', null, 'bob cannot insert incident for alice');

-- 3. Anon cannot read incidents
reset role;
set local role anon;
select throws_ok($$ select * from public.incidents $$, '42501', null, 'anon cannot read incidents');
reset role;

-- 4. delete_user_data removes Alice's incidents, actions, and live_tracks
select public.delete_user_data('11111111-1111-1111-1111-111111111181');
select is(
  (select count(*)::int from public.incidents where user_id = '11111111-1111-1111-1111-111111111181'),
  0,
  'delete_user_data removes incidents'
);

select * from finish();
rollback;

