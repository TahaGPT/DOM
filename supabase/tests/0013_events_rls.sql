-- pgTAP tests for events, event_attendees, event_updates, RLS, share_code RPC & host-limit trigger (F4.1)
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- ── helpers ───────────────────────────────────────────────────────────────────
insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000097', now(), now()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000098', now(), now()),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000099', now(), now())
on conflict do nothing;

insert into public.events (id, host_id, title, starts_at, visibility, share_code, status)
values
  ('11111111-1111-1111-1111-111111111111'::uuid, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'Public Ride', now() + interval '1 day', 'public', 'PUB123', 'published'),
  ('22222222-2222-2222-2222-222222222222'::uuid, 'cccccccc-cccc-cccc-cccc-cccccccccccc'::uuid, 'Unlisted Ride', now() + interval '2 days', 'unlisted', 'UNL456', 'published'),
  ('33333333-3333-3333-3333-333333333333'::uuid, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'Private Ride', now() + interval '3 days', 'private', 'PRV789', 'published');

-- ── test 1: anon cannot read events table directly ────────────────────────────
set local role anon;
select throws_ok($$ select * from public.events $$, '42501', null, 'anon: cannot read events directly');

-- ── test 2: anon can fetch unlisted event by share_code RPC ───────────────────
select is(
  (select count(*)::int from public.get_event_by_share_code('UNL456')),
  1,
  'unlisted event fetchable by share_code RPC'
);
reset role;

-- ── test 3 & 4: other authenticated user sees public, not unlisted or private ─
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.events where id = '11111111-1111-1111-1111-111111111111'::uuid),
  1,
  'other user: can read public published event'
);

select is(
  (select count(*)::int from public.events where id in ('22222222-2222-2222-2222-222222222222'::uuid, '33333333-3333-3333-3333-333333333333'::uuid)),
  0,
  'other user: cannot read unlisted or private event directly'
);

select throws_ok(
  $$ insert into public.event_attendees (event_id, user_id, status)
     values ('33333333-3333-3333-3333-333333333333'::uuid, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'going') $$,
  '42501',
  null,
  'client cannot self-enroll in a private event before F4.2 RSVP policies'
);

reset role;

-- ── test 5: attendee can read private event ───────────────────────────────────
insert into public.event_attendees (event_id, user_id, status)
values ('33333333-3333-3333-3333-333333333333'::uuid, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'going');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.events where id = '33333333-3333-3333-3333-333333333333'::uuid),
  1,
  'attendee: can read private event'
);
reset role;

-- ── test 6: host-limit trigger blocks 3rd active/published event for free host ──
select throws_ok(
  $$ insert into public.events (host_id, title, starts_at, visibility, share_code, status)
     values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'Third Ride', now() + interval '4 days', 'public', 'TRD999', 'published') $$,
  'P0001',
  'HOST_LIMIT_EVENTS',
  'host-limit trigger blocks 3rd published event for free user'
);

-- ── test 7: drafts do not count toward host limit ─────────────────────────────
select lives_ok(
  $$ insert into public.events (host_id, title, starts_at, visibility, share_code, status)
     values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'Draft Ride', now() + interval '4 days', 'public', 'DRF999', 'draft') $$,
  'drafts are allowed beyond active limit'
);

-- ── test 8: delete_user_data removes host events ──────────────────────────────
select public.delete_user_data('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid);
select is(
  (select count(*)::int from public.events where host_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid),
  0,
  'delete_user_data removes events'
);

select * from finish();
rollback;
