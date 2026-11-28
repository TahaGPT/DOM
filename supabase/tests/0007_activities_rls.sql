-- F2.1: activities RLS (private hidden, public visible, owner CRUD), privacy trim, delete_user_data cleanup.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at)
values ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000071', now(), now()),
       ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000072', now(), now());

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

-- 1. Alice can insert a private ride and a public ride (~2.2 km line)
select lives_ok($$
  insert into public.activities (client_id, user_id, started_at, ended_at, distance_m, moving_s, visibility, privacy_trim_m, path)
  values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', '11111111-1111-1111-1111-111111111111', now() - interval '10 minutes', now(), 2200, 300, 'private', 300,
      extensions.st_geogfromtext('LINESTRING(73.0600 33.6900, 73.0600 33.7100)')),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', '11111111-1111-1111-1111-111111111111', now() - interval '20 minutes', now() - interval '11 minutes', 2200, 300, 'public', 300,
      extensions.st_geogfromtext('LINESTRING(73.0600 33.6900, 73.0600 33.7100)'))
$$, 'alice can insert private and public activities');

-- 2. Privacy trim shortened the public path (~2220 m -> ~1620 m), while private stayed full (~2220 m)
select ok(
  (select extensions.st_length(path) < 1800 from public.activities where client_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2'),
  'public activity path is privacy-trimmed'
);
select ok(
  (select extensions.st_length(path) > 2000 from public.activities where client_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1'),
  'private activity path is not trimmed'
);

-- 3. Bob sees Alice's public ride, but NOT her private ride, and cannot insert for Alice
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select is(
  (select count(*)::int from public.activities where user_id = '11111111-1111-1111-1111-111111111111' and visibility = 'private'),
  0,
  'bob cannot see alices private rides'
);
select is(
  (select count(*)::int from public.activities where user_id = '11111111-1111-1111-1111-111111111111' and visibility = 'public'),
  1,
  'bob can see alices public rides'
);
select throws_ok($$
  insert into public.activities (client_id, user_id, started_at, ended_at)
  values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', '11111111-1111-1111-1111-111111111111', now(), now())
$$, '42501', null, 'bob cannot insert activity for alice');

-- 4. Anon cannot read activities
reset role;
set local role anon;
select throws_ok($$ select * from public.activities $$, '42501', null, 'anon cannot read activities');
reset role;

-- 5. delete_user_data removes Alice's activities
select public.delete_user_data('11111111-1111-1111-1111-111111111111');
select is(
  (select count(*)::int from public.activities where user_id = '11111111-1111-1111-1111-111111111111'),
  0,
  'delete_user_data removes activities'
);

select * from finish();
rollback;

