-- F1.6: push_tokens RLS (owner-only) + delete_user_data cleanup.  Run: pnpm test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at)
values ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000093', now(), now()),
       ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000094', now(), now());

insert into public.push_tokens (user_id, token, platform)
values ('22222222-2222-2222-2222-222222222222', 'ExponentPushToken[rider-b]', 'android');

-- Act as rider A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select lives_ok($$
  insert into public.push_tokens (user_id, token, platform)
  values ('11111111-1111-1111-1111-111111111111', 'ExponentPushToken[rider-a]', 'android')
$$, 'A can insert their own push token');

select throws_ok($$
  insert into public.push_tokens (user_id, token, platform)
  values ('22222222-2222-2222-2222-222222222222', 'ExponentPushToken[spoof]', 'android')
$$, '42501', null, 'A cannot insert a push token for B');

select is((select count(*)::int from public.push_tokens), 1, 'A sees only their own push tokens');
select is((select token from public.push_tokens), 'ExponentPushToken[rider-a]', '… and it is A''s token');

update public.push_tokens set token = 'ExponentPushToken[hacked]' where user_id = '22222222-2222-2222-2222-222222222222';
delete from public.push_tokens where user_id = '22222222-2222-2222-2222-222222222222';

reset role;
select is((select token from public.push_tokens where user_id = '22222222-2222-2222-2222-222222222222'), 'ExponentPushToken[rider-b]',
  'A could not update or delete B''s push token');

set local role anon;
select throws_ok($$ select * from public.push_tokens $$, '42501', null, 'anon cannot read push_tokens');
reset role;

-- A can delete their own token via RLS
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select lives_ok($$ delete from public.push_tokens where user_id = '11111111-1111-1111-1111-111111111111' $$, 'A can delete their own push token');
reset role;

-- delete_user_data removes B's push_tokens + profile cleanly and is idempotent
select public.delete_user_data('22222222-2222-2222-2222-222222222222');
select public.delete_user_data('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.push_tokens where user_id = '22222222-2222-2222-2222-222222222222'), 0,
  'delete_user_data removes the rider''s push tokens');
select is((select count(*)::int from public.profiles where id = '22222222-2222-2222-2222-222222222222'), 0,
  '… and removes their profile');

select * from finish();
rollback;

