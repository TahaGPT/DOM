-- Delete account removes the social, beacon and assistant data too, and leaves other riders' data alone.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at) values
  ('f7d00000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000007201', now(), now()),
  ('f7d00000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000007202', now(), now()),
  ('f7d00000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000007203', now(), now());
-- 01 = the rider who deletes their account, 02 and 03 stay

insert into public.activities (id, client_id, user_id, mode, started_at, ended_at, visibility) values
  ('f7d0a000-0000-4000-8000-000000000001', 'f7d0c000-0000-4000-8000-000000000001', 'f7d00000-0000-4000-8000-000000000001', 'solo', now() - interval '2 hours', now() - interval '1 hour', 'public'),
  ('f7d0a000-0000-4000-8000-000000000002', 'f7d0c000-0000-4000-8000-000000000002', 'f7d00000-0000-4000-8000-000000000002', 'solo', now() - interval '2 hours', now() - interval '1 hour', 'public');
insert into public.follows (follower_id, followee_id) values
  ('f7d00000-0000-4000-8000-000000000001', 'f7d00000-0000-4000-8000-000000000002'),
  ('f7d00000-0000-4000-8000-000000000003', 'f7d00000-0000-4000-8000-000000000001'),
  ('f7d00000-0000-4000-8000-000000000003', 'f7d00000-0000-4000-8000-000000000002');
insert into public.blocks (blocker_id, blocked_id) values
  ('f7d00000-0000-4000-8000-000000000001', 'f7d00000-0000-4000-8000-000000000003'),
  ('f7d00000-0000-4000-8000-000000000002', 'f7d00000-0000-4000-8000-000000000001');
insert into public.revs (activity_id, user_id) values
  ('f7d0a000-0000-4000-8000-000000000002', 'f7d00000-0000-4000-8000-000000000001'),
  ('f7d0a000-0000-4000-8000-000000000002', 'f7d00000-0000-4000-8000-000000000003');
insert into public.beacons (user_id, token, expires_at, recipients) values
  ('f7d00000-0000-4000-8000-000000000001', 'tok-delete-me-aaaaaaaaaa', now() + interval '1 hour', '[{"name":"Mom"}]'),
  ('f7d00000-0000-4000-8000-000000000002', 'tok-keep-me-bbbbbbbbbbb', now() + interval '1 hour', '[{"name":"Dad"}]');
select public.ai_consume_chat('f7d00000-0000-4000-8000-000000000001', '2026-12', 5);
select public.ai_consume_chat('f7d00000-0000-4000-8000-000000000002', '2026-12', 5);

select lives_ok($$ select public.delete_user_data('f7d00000-0000-4000-8000-000000000001') $$, 'deleting a rider''s data works');
select is((select count(*)::int from public.follows where 'f7d00000-0000-4000-8000-000000000001' in (follower_id, followee_id)), 0, 'every follow to or from them is gone');
select is((select count(*)::int from public.follows), 1, 'other riders'' follows stay');
select is((select count(*)::int from public.blocks where 'f7d00000-0000-4000-8000-000000000001' in (blocker_id, blocked_id)), 0, 'every block either way is gone');
select is((select count(*)::int from public.revs where user_id = 'f7d00000-0000-4000-8000-000000000001'), 0, 'their Revs are gone');
select is((select count(*)::int from public.revs), 1, 'other riders'' Revs stay');
select is((select count(*)::int from public.beacons where user_id = 'f7d00000-0000-4000-8000-000000000001'), 0, 'their beacons are gone');
select is((select count(*)::int from public.beacons), 1, 'other riders'' beacons stay');
select is((select count(*)::int from public.ai_chat_usage where user_id = 'f7d00000-0000-4000-8000-000000000001'), 0, 'their assistant counter is gone');

select * from finish();
rollback;
