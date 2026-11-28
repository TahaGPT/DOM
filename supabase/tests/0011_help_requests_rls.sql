-- pgTAP tests for help_requests & help_request_recipients RLS (F3.6)
begin;

select plan(6);

-- ── helpers ───────────────────────────────────────────────────────────────────
-- simulate two Supabase auth users
do $$
begin
  insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'rider@test.com', '{}', '{}', now(), now()),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'other@test.com', '{}', '{}', now(), now())
  on conflict do nothing;
end $$;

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
select is(
  (select count(*)::int from public.help_requests),
  0,
  'anon: cannot read help_requests'
);

-- ── test 2: anon cannot read help_request_recipients ─────────────────────────
select is(
  (select count(*)::int from public.help_request_recipients),
  0,
  'anon: cannot read help_request_recipients'
);

-- ── test 3: other authenticated user cannot read rider's request ──────────────
set local role authenticated;
set local request.jwt.claims to '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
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
set local request.jwt.claims to '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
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

