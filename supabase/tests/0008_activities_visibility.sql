-- F2.5: RLS test — followers-only rides hidden from non-followers
-- (and public rides visible to all authenticated users)
-- Uses pgTAP.

begin;

select plan(6);

-- ── Setup ──────────────────────────────────────────────────────────────────────
-- Two test users
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'owner@test.dom'),
  ('bbbbbbbb-0000-0000-0000-000000000001', 'other@test.dom')
on conflict do nothing;

-- Three activities by the owner
insert into public.activities
  (id, client_id, user_id, mode, started_at, ended_at, visibility)
values
  ('11111111-0000-0000-0000-000000000001',
   '11111111-0000-0000-0000-000000000011',
   'aaaaaaaa-0000-0000-0000-000000000001',
   'solo',
   now() - interval '1 hour',
   now(),
   'public'),
  ('11111111-0000-0000-0000-000000000002',
   '11111111-0000-0000-0000-000000000012',
   'aaaaaaaa-0000-0000-0000-000000000001',
   'solo',
   now() - interval '2 hours',
   now() - interval '1 hour',
   'followers'),
  ('11111111-0000-0000-0000-000000000003',
   '11111111-0000-0000-0000-000000000013',
   'aaaaaaaa-0000-0000-0000-000000000001',
   'solo',
   now() - interval '3 hours',
   now() - interval '2 hours',
   'private')
on conflict do nothing;

-- ── Test 1: owner can see all 3 of their own activities ───────────────────────
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

select is(
  (select count(*)::int from public.activities
   where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  3,
  'owner sees all 3 own activities'
);

-- ── Test 2: other user sees only the public ride ──────────────────────────────
set local "request.jwt.claims" to '{"sub":"bbbbbbbb-0000-0000-0000-000000000001","role":"authenticated"}';

select is(
  (select count(*)::int from public.activities
   where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'
     and visibility = 'public'),
  1,
  'other user sees 1 public activity'
);

select is(
  (select count(*)::int from public.activities
   where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'
     and visibility = 'followers'),
  0,
  'other user cannot see followers-only activity (not a follower)'
);

select is(
  (select count(*)::int from public.activities
   where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'
     and visibility = 'private'),
  0,
  'other user cannot see private activity'
);

-- ── Test 3: soft-deleted rides excluded when filtering deleted_at is null ─────
set local "request.jwt.claims" to '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';

update public.activities
  set deleted_at = now()
  where id = '11111111-0000-0000-0000-000000000003';

select is(
  (select count(*)::int from public.activities
   where user_id = 'aaaaaaaa-0000-0000-0000-000000000001'
     and deleted_at is null),
  2,
  'owner sees 2 non-deleted activities after soft-deleting one'
);

-- ── Test 4: title/notes fields nullable ───────────────────────────────────────
select is(
  (select title from public.activities
   where id = '11111111-0000-0000-0000-000000000001'),
  null::text,
  'title starts as null'
);

select finish();
rollback;

