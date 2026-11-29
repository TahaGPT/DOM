-- F1.2: profiles trigger + RLS + public_profiles + delete_user_data.  Run: pnpm test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- two riders, created the way Supabase Auth creates them
insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at)
values ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000091', now(), now()),
       ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000092', now(), now());

select is((select count(*)::int from public.profiles where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')), 2,
  'the trigger creates a profile for every new auth user');
update public.profiles set display_name = 'Bilal', city = 'Lahore' where id = '22222222-2222-2222-2222-222222222222';

-- act as rider A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select is((select count(*)::int from public.profiles), 1, 'A sees exactly one profile: their own');
select is((select id from public.profiles), '11111111-1111-1111-1111-111111111111'::uuid, '… and it is theirs');

update public.profiles set display_name = 'Hacked' where id = '22222222-2222-2222-2222-222222222222';
select lives_ok($$ update public.profiles set display_name = 'Ali', onboarded_at = now() where id = '11111111-1111-1111-1111-111111111111' $$,
  'A can update their own profile');
select throws_ok($$ update public.profiles set created_at = now() - interval '1 year' where id = '11111111-1111-1111-1111-111111111111' $$,
  '42501', null, 'A cannot change created_at (column grant)');
select throws_ok($$ insert into public.profiles (id) values ('33333333-3333-3333-3333-333333333333') $$,
  '42501', null, 'A cannot insert profiles');
select throws_ok($$ delete from public.profiles $$, '42501', null, 'A cannot delete profiles');

select is((select display_name from public.public_profiles where id = '22222222-2222-2222-2222-222222222222'), 'Bilal',
  'public_profiles shows other riders'' public fields');
select is(
  (select array_agg(column_name::text order by ordinal_position) from information_schema.columns where table_schema = 'public' and table_name = 'public_profiles'),
  array['id', 'display_name', 'avatar_url', 'city', 'avatar_path'], 'public_profiles exposes only public fields');
select throws_ok($$ select public.delete_user_data('22222222-2222-2222-2222-222222222222') $$, '42501', null, 'riders cannot call delete_user_data');

reset role;
select is((select display_name from public.profiles where id = '22222222-2222-2222-2222-222222222222'), 'Bilal', 'A could not update B''s profile');
select ok((select onboarded_at is not null from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 'A''s own update was saved');

set local role anon;
select throws_ok($$ select * from public.public_profiles $$, '42501', null, 'anon cannot read public_profiles');
reset role;

-- deletion: service role path, idempotent
select public.delete_user_data('11111111-1111-1111-1111-111111111111');
select public.delete_user_data('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 0,
  'delete_user_data removes the rider''s profile and is safe to run twice');

select * from finish();
rollback;
