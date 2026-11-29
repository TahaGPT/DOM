-- Review fixes (2026-11-29): SOS claim, cross-incident writes, Help Circle schema, profile columns, bike year.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at)
values ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000201', now(), now()),
       ('aaaaaaaa-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000202', now(), now());

-- claim_incident: first claim wins, owner-only, never twice, done after dispatch
select is(public.claim_incident('bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'crash', null, 33.6, 73.0, null, now()),
  'claimed', 'first claim creates the incident');
select is(public.claim_incident('bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'crash', null, 33.6, 73.0, null, now()),
  'busy', 'an overlapping retry is told to wait (no double SMS)');
select is(public.claim_incident('bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000002', 'crash', null, 1, 1, null, now()),
  'forbidden', 'another user cannot take over the incident id');
select is((select user_id from public.incidents where id = 'bbbbbbbb-0000-4000-8000-000000000001'),
  'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'owner unchanged');
update public.incidents set status = 'dispatched' where id = 'bbbbbbbb-0000-4000-8000-000000000001';
select is(public.claim_incident('bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'crash', null, 33.6, 73.0, null, now()),
  'done', 'a dispatched incident is reported done (idempotent)');
select is(public.claim_incident('bbbbbbbb-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'manual', null, null, null, null, now() - interval '5 minutes'),
  'claimed', 'second incident claimed');
select is(public.claim_incident('bbbbbbbb-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'manual', null, null, null, null, now()),
  'claimed', 'a stuck claim (function crashed) can be retaken after 60 s');

-- riders: no cross-incident action rows, no access to the service-only helpers
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}', true);
select throws_ok($$
  insert into public.incident_actions (incident_id, user_id, kind, target_label, status)
  values ('bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000002', 'sms', 'Fake', 'delivered')
$$, '42501', null, 'a rider cannot add rows to someone else''s SOS log');
select throws_ok($$ select public.claim_incident('bbbbbbbb-0000-4000-8000-000000000009', 'aaaaaaaa-0000-4000-8000-000000000002', 'crash', null, null, null, null, now()) $$,
  '42501', null, 'riders cannot call claim_incident directly');
select throws_ok($$ select * from public.push_tokens_for_phones(array['+920000000201']) $$,
  '42501', null, 'riders cannot look up other users'' push tokens');
select lives_ok($$ update public.profiles set bio = 'Weekend tourer', units = 'metric', is_public = true, avatar_path = 'x/y.jpg'
  where id = 'aaaaaaaa-0000-4000-8000-000000000002' $$, 'profile screen columns exist and are writable by the owner');
reset role;

select has_column('public', 'help_requests', 'client_id', 'help_requests.client_id exists (Help Circle idempotency)');
select lives_ok($$ insert into public.bikes (user_id, make, model, year, fuel_type)
  values ('aaaaaaaa-0000-4000-8000-000000000001', 'Honda', 'CB150F', 2028, 'petrol') $$, 'a 2028 model year is accepted');
select ok((select prosrc is not null and 'search_path=""' = any(proconfig) from pg_proc where proname = 'check_bike_limit'),
  'check_bike_limit pins its search_path');

select * from finish();
rollback;
