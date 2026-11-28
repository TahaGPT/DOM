-- F1.3: user_safety_settings RLS (owner-only), safe defaults, and delete_user_data cleanup.  Run: pnpm test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at)
values ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000095', now(), now()),
       ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000096', now(), now());

insert into public.user_safety_settings (user_id)
values ('22222222-2222-2222-2222-222222222222');

-- Safe defaults: crash detection ON, auto-dial OFF
select is((select crash_detection_enabled from public.user_safety_settings where user_id = '22222222-2222-2222-2222-222222222222'), true,
  'crash_detection_enabled defaults to true');
select is((select auto_dial_enabled from public.user_safety_settings where user_id = '22222222-2222-2222-2222-222222222222'), false,
  'auto_dial_enabled defaults to false');

-- Act as rider A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select lives_ok($$
  insert into public.user_safety_settings (user_id, sensitivity, auto_dial_enabled)
  values ('11111111-1111-1111-1111-111111111111', 'high', false)
$$, 'A can insert their own safety settings');

select throws_ok($$
  insert into public.user_safety_settings (user_id, sensitivity)
  values ('22222222-2222-2222-2222-222222222222', 'low')
$$, '42501', null, 'A cannot insert safety settings for B');

select is((select count(*)::int from public.user_safety_settings), 1, 'A sees only their own safety settings');
select is((select sensitivity from public.user_safety_settings), 'high', '… and it is A''s sensitivity');

update public.user_safety_settings set auto_dial_enabled = true where user_id = '22222222-2222-2222-2222-222222222222';
delete from public.user_safety_settings where user_id = '22222222-2222-2222-2222-222222222222';

reset role;
select is((select auto_dial_enabled from public.user_safety_settings where user_id = '22222222-2222-2222-2222-222222222222'), false,
  'A could not update or delete B''s safety settings');

set local role anon;
select throws_ok($$ select * from public.user_safety_settings $$, '42501', null, 'anon cannot read user_safety_settings');
reset role;

-- A can update their own settings
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select lives_ok($$
  update public.user_safety_settings set crash_detection_enabled = false where user_id = '11111111-1111-1111-1111-111111111111'
$$, 'A can update their own safety settings');
reset role;

-- delete_user_data removes B's safety settings + profile cleanly and is idempotent
select public.delete_user_data('22222222-2222-2222-2222-222222222222');
select public.delete_user_data('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.user_safety_settings where user_id = '22222222-2222-2222-2222-222222222222'), 0,
  'delete_user_data removes the rider''s safety settings');
select is((select count(*)::int from public.profiles where id = '22222222-2222-2222-2222-222222222222'), 0,
  '… and removes their profile');

select * from finish();
rollback;

