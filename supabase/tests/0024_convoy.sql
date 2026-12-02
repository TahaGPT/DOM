-- F4.4: who may share, who may join the live channel, the 50-sharer cap, automatic ends, and "no positions stored".
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at)
select ('c4000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       '9200000044' || lpad(n::text, 2, '0'), now(), now()
from generate_series(1, 54) n;
-- 01 = host, 02 = rider, 03 = rider not checked in, 04 = outsider, 05..54 = a big group

insert into public.events (id, host_id, title, starts_at, meet_lat, meet_lng, meet_label, status) values
  ('c4e00000-0000-4000-8000-000000000001', 'c4000000-0000-4000-8000-000000000001', 'Convoy ride', now(), 33.7, 73.05, 'Zero Point', 'draft');
update public.events set status = 'published' where id = 'c4e00000-0000-4000-8000-000000000001';
insert into public.event_attendees (event_id, user_id, status)
select 'c4e00000-0000-4000-8000-000000000001', ('c4000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'going'
from generate_series(2, 54) n where n <> 4;
update public.event_attendees set checked_in_at = now() where event_id = 'c4e00000-0000-4000-8000-000000000001' and user_id <> 'c4000000-0000-4000-8000-000000000003';

-- nothing in the schema can hold a convoy position
select is((select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_schema = 'public' and table_name = 'convoy_sessions'),
          'event_id,user_id,sharing_started_at,expires_at,stopped_at,stop_reason', 'sessions record who and when, never where');
select policies_are('realtime', 'messages', array['convoy channel: members receive', 'convoy channel: members send']);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c4000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select throws_ok($$ select * from public.start_convoy_session('c4e00000-0000-4000-8000-000000000001') $$, 'P0001', 'RIDE_NOT_LIVE', 'sharing starts only once the ride is live');
reset role;
update public.events set status = 'live' where id = 'c4e00000-0000-4000-8000-000000000001';
set local role authenticated;
select is(public.is_convoy_member('ride:c4e00000-0000-4000-8000-000000000001:1'), false, 'checked in but not sharing: no channel');
select lives_ok($$ select * from public.start_convoy_session('c4e00000-0000-4000-8000-000000000001') $$, 'a checked-in rider opts in');
select is(public.is_convoy_member('ride:c4e00000-0000-4000-8000-000000000001:1'), true, 'sharing: may join the channel');
select is(public.is_convoy_member('ride:c4e00000-0000-4000-8000-000000000001:2'), false, 'wrong channel number refused');
select is(public.is_convoy_member('ride:c4e00000-0000-4000-8000-000000000001'), false, 'a topic without a number is refused');
select is(public.is_convoy_member('ride:not-a-ride:1'), false, 'garbage topics are refused');
select throws_ok($$ insert into public.convoy_sessions (event_id, user_id, expires_at) values ('c4e00000-0000-4000-8000-000000000001', 'c4000000-0000-4000-8000-000000000002', now() + interval '1 year') $$,
  '42501', null, 'riders cannot write sessions directly');
select ok((select expires_at <= now() + interval '12 hours' from public.convoy_sessions where user_id = 'c4000000-0000-4000-8000-000000000002'), 'sharing expires within 12 hours');
select lives_ok($$ select public.stop_convoy_session('c4e00000-0000-4000-8000-000000000001') $$, 'one call stops sharing');
select is(public.is_convoy_member('ride:c4e00000-0000-4000-8000-000000000001:1'), false, 'stopped: no channel');
select is((select active from public.convoy_status('c4e00000-0000-4000-8000-000000000001')), false, 'status says stopped');

select set_config('request.jwt.claims', '{"sub":"c4000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select throws_ok($$ select * from public.start_convoy_session('c4e00000-0000-4000-8000-000000000001') $$, 'P0001', 'NOT_CHECKED_IN', 'not checked in: cannot share');
select set_config('request.jwt.claims', '{"sub":"c4000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select throws_ok($$ select * from public.start_convoy_session('c4e00000-0000-4000-8000-000000000001') $$, 'P0001', 'NOT_CHECKED_IN', 'outsiders cannot share');
select is((select count(*)::int from public.convoy_status('c4e00000-0000-4000-8000-000000000001')), 0, 'outsiders learn nothing about who is sharing');

-- fill all 50 places (riders 05..54), then a 51st is refused
reset role;
insert into public.convoy_sessions (event_id, user_id, expires_at)
select 'c4e00000-0000-4000-8000-000000000001', ('c4000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, now() + interval '12 hours' from generate_series(5, 54) n;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c4000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select throws_ok($$ select * from public.start_convoy_session('c4e00000-0000-4000-8000-000000000001') $$, 'P0001', 'CONVOY_FULL', 'the 51st sharer is told it is full');
select set_config('request.jwt.claims', '{"sub":"c4000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select lives_ok($$ select * from public.start_convoy_session('c4e00000-0000-4000-8000-000000000001') $$, 'someone already sharing is never pushed out');
reset role;
select is(public.convoy_cap('c4000000-0000-4000-8000-000000000001'), 50, 'every host gets the same 50 places: no paid plan');
-- one rider leaves, so rider 02 can start sharing (used by the removal checks below)
delete from public.convoy_sessions where user_id = 'c4000000-0000-4000-8000-000000000054';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c4000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select count(*) from public.start_convoy_session('c4e00000-0000-4000-8000-000000000001');

-- removal ends the session and moves everyone to a new channel
select set_config('request.jwt.claims', '{"sub":"c4000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select lives_ok($$ select public.remove_rider('c4e00000-0000-4000-8000-000000000001', 'c4000000-0000-4000-8000-000000000002') $$, 'host removes a rider');
reset role;
select is((select stop_reason from public.convoy_sessions where user_id = 'c4000000-0000-4000-8000-000000000002'), 'left', 'their sharing ended');
select is((select convoy_epoch from public.events where id = 'c4e00000-0000-4000-8000-000000000001'), 2, 'the channel number moved on');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c4000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select is((select topic from public.convoy_status('c4e00000-0000-4000-8000-000000000001')), 'ride:c4e00000-0000-4000-8000-000000000001:2', 'sharers are pointed to the new channel');

-- 12-hour limit
reset role;
update public.convoy_sessions set expires_at = now() - interval '1 second' where user_id = 'c4000000-0000-4000-8000-000000000006';
select is(public.expire_convoy_sessions(), 1, 'the expiry job stops overdue sessions');
-- ride ends → all stop
update public.events set status = 'ended' where id = 'c4e00000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.convoy_sessions where event_id = 'c4e00000-0000-4000-8000-000000000001' and stopped_at is null), 0, 'ending the ride stops every session at once');
select isnt_empty($$ select 1 from cron.job where jobname = 'expire-convoy-sessions' and schedule = '* * * * *' $$, 'expiry runs every minute');
select public.delete_user_data('c4000000-0000-4000-8000-000000000005');
select is((select count(*)::int from public.convoy_sessions where user_id = 'c4000000-0000-4000-8000-000000000005'), 0, 'account deletion removes sessions');

select * from finish();
rollback;
