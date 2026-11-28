-- pgTAP tests for help_requests & help_request_recipients RLS (F3.6)
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- ── helpers ───────────────────────────────────────────────────────────────────
insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000093', now(), now()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000094', now(), now())
on conflict do nothing;

-- insert a help_request as the rider (service_role, bypasses RLS)
insert into public.help_requests (id, rider_id, problem, status)
values ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'::uuid,
        'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid,
        'puncture', 'active');

insert into public.help_request_recipients (id, request_id, name, channel, status)
values ('ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid,
        'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'::uuid,
        'Bilal', 'sms', 'sending');

-- ── test 1: anon cannot read help_requests ────────────────────────────────────
set local role anon;
select throws_ok($$ select * from public.help_requests $$, '42501', null, 'anon: cannot read help_requests');

-- ── test 2: anon cannot read help_request_recipients ─────────────────────────
select throws_ok($$ select * from public.help_request_recipients $$, '42501', null, 'anon: cannot read help_request_recipients');
reset role;

-- ── test 3: other authenticated user cannot read rider's request ──────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.help_requests),
  0,
  'other user: cannot read help_requests'
);

-- ── test 4: other user cannot read recipient rows ────────────────────────────
select is(
  (select count(*)::int from public.help_request_recipients),
  0,
  'other user: cannot read help_request_recipients'
);

-- ── test 5: rider can read their own request ──────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.help_requests where rider_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid),
  1,
  'rider: can read own help_requests'
);

-- ── test 6: rider can read their own recipient rows ───────────────────────────
select is(
  (select count(*)::int from public.help_request_recipients),
  1,
  'rider: can read own help_request_recipients'
);

select * from finish();
rollback;
