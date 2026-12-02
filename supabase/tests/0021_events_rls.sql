-- F4.1 events: visibility rules, host-only writes, share codes, host limit, publish rules, deletion.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at) values
  ('e0000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000301', now(), now()),
  ('e0000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000302', now(), now());

-- host = user 1
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

select lives_ok($$
  insert into public.events (id, host_id, title, starts_at, meet_lat, meet_lng, meet_label, visibility)
  values ('ee000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'Murree Breakfast Run',
          now() + interval '3 days', 33.7215, 73.0433, 'Shell, Zero Point', 'public')
$$, 'host can create a draft');
select ok((select share_code ~ '^[A-Z2-9]{6}$' from public.events where id = 'ee000000-0000-4000-8000-000000000001'), 'a 6-char share code is generated');
select ok((select meet_point is not null from public.events where id = 'ee000000-0000-4000-8000-000000000001'), 'meet_point geography is derived from lat/lng');
select throws_ok($$
  insert into public.events (host_id, title, starts_at, meet_lat, meet_lng, meet_label)
  values ('e0000000-0000-4000-8000-000000000002', 'Not mine', now() + interval '1 day', 33.7, 73.0, 'x')
$$, '42501', null, 'cannot create a ride for someone else');
select throws_ok($$ update public.events set share_code = 'AAAAAA' where id = 'ee000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'host cannot change the share code');

select lives_ok($$ update public.events set status = 'published' where id = 'ee000000-0000-4000-8000-000000000001' $$, 'host publishes');
select ok((select published_at is not null from public.events where id = 'ee000000-0000-4000-8000-000000000001'), 'published_at is set');
select is((select role from public.event_attendees where event_id = 'ee000000-0000-4000-8000-000000000001' and user_id = 'e0000000-0000-4000-8000-000000000001'),
  'lead', 'the host joins as lead when publishing');
select lives_ok($$ insert into public.event_updates (event_id, author_id, body) values
  ('ee000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'Meeting point moved to Shell, Zero Point') $$, 'host posts an update');

-- unlisted and private rides by the same host
insert into public.events (id, host_id, title, starts_at, meet_lat, meet_lng, meet_label, visibility, status) values
  ('ee000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'Unlisted run', now() + interval '4 days', 33.7, 73.0, 'Here', 'unlisted', 'draft'),
  ('ee000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001', 'Private run', now() + interval '5 days', 33.7, 73.0, 'Here', 'private', 'draft');
update public.events set status = 'published' where id = 'ee000000-0000-4000-8000-000000000002';
update public.events set status = 'published' where id = 'ee000000-0000-4000-8000-000000000003';
insert into public.events (host_id, title, starts_at, meet_lat, meet_lng, meet_label, visibility, status)
select 'e0000000-0000-4000-8000-000000000001', 'Extra run ' || n, now() + interval '6 days', 33.7, 73.0, 'Here', 'private', 'published' from generate_series(1, 7) n;
select throws_ok($$ insert into public.events (host_id, title, starts_at, meet_lat, meet_lng, meet_label, visibility, status)
  values ('e0000000-0000-4000-8000-000000000001', 'Eleventh', now() + interval '6 days', 33.7, 73.0, 'Here', 'private', 'published') $$,
  'P0001', 'HOST_LIMIT_REACHED', 'a host can run 10 active rides (all free); the 11th is refused');
select throws_ok($$ insert into public.events (host_id, title, starts_at, meet_lat, meet_lng, meet_label, status)
  values ('e0000000-0000-4000-8000-000000000001', 'Old', now() - interval '2 days', 33.7, 73.0, 'x', 'draft');
  update public.events set status = 'cancelled' where title = 'Murree Breakfast Run';
  update public.events set status = 'published' where title = 'Old' $$,
  'P0001', 'START_IN_PAST', 'cannot publish a ride that already started');

-- rider = user 2
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*)::int from public.events where id = 'ee000000-0000-4000-8000-000000000001'), 1, 'a public ride is listed');
select is((select count(*)::int from public.events where id = 'ee000000-0000-4000-8000-000000000002'), 0, 'an unlisted ride is not listed');
select is((select count(*)::int from public.event_by_code((select share_code from public.events where false) )), 0, 'a bad code returns nothing');
select is((select title from public.event_by_id('ee000000-0000-4000-8000-000000000002')), 'Unlisted run', 'an unlisted ride opens by its link');
select is((select count(*)::int from public.events where id = 'ee000000-0000-4000-8000-000000000003'), 0, 'someone else''s draft/private ride is invisible');
update public.events set title = 'Hijacked' where id = 'ee000000-0000-4000-8000-000000000001';
select throws_ok($$ insert into public.event_updates (event_id, author_id, body) values
  ('ee000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000002', 'fake') $$, '42501', null, 'non-hosts cannot post updates');
reset role;
select is((select title from public.events where id = 'ee000000-0000-4000-8000-000000000001'), 'Murree Breakfast Run', 'non-hosts cannot edit a ride');

select public.delete_user_data('e0000000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.events where host_id = 'e0000000-0000-4000-8000-000000000001'), 0, 'deleting an account removes the rides it hosted');

select * from finish();
rollback;
