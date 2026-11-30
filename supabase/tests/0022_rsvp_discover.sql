-- F4.2: RSVP rules (capacity → waitlist, leave → promote, approval → pending), visibility of the attendee list,
-- discovery filters and the public share card.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at)
select ('f0000000-0000-4000-8000-00000000000' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       '92000000040' || n, now(), now()
from generate_series(1, 5) n;
-- 1 = host, 2..4 = riders, 5 = outsider

insert into public.events (id, host_id, title, starts_at, meet_lat, meet_lng, meet_label, capacity, visibility, status, pace) values
  ('fe000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001', 'Margalla loop', now() + interval '2 days', 33.7215, 73.0433, 'Zero Point', 3, 'public', 'draft', 'chill'),
  ('fe000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000001', 'Approval run', now() + interval '3 days', 33.70, 73.05, 'F-9 Park', null, 'unlisted', 'draft', 'steady'),
  ('fe000000-0000-4000-8000-000000000003', 'f0000000-0000-4000-8000-000000000003', 'Lahore night ride', now() + interval '4 days', 31.5204, 74.3587, 'Liberty', null, 'public', 'draft', 'spirited');
update public.events set status = 'published' where id::text like 'fe000000-%';
update public.events set approval_required = true where id = 'fe000000-0000-4000-8000-000000000002';

set local role authenticated;
-- rider 2: going (seat 2 of 3, the host holds seat 1)
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select status from public.rsvp('fe000000-0000-4000-8000-000000000001', 'going')), 'going', 'a rider joins');
select is((select status from public.rsvp('fe000000-0000-4000-8000-000000000001', 'going')), 'going', 'a second tap changes nothing (idempotent)');
select throws_ok($$ insert into public.event_attendees (event_id, user_id, status) values ('fe000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000002', 'going') $$,
  '42501', null, 'riders cannot write attendee rows directly');
-- rider 3: takes the last seat; rider 4: waitlisted #1
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select status from public.rsvp('fe000000-0000-4000-8000-000000000001', 'going')), 'going', 'last seat taken');
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select results_eq($$ select status, waitlist_position from public.rsvp('fe000000-0000-4000-8000-000000000001', 'going') $$,
  $$ values ('waitlist'::text, 1) $$, 'full ride → waitlisted with position');
select is((select my_status from public.event_stats('fe000000-0000-4000-8000-000000000001')), 'waitlist', 'event_stats reports my status');
select is((select count(*)::int from public.event_attendees where event_id = 'fe000000-0000-4000-8000-000000000001'), 4, 'a waitlisted rider can see the attendee list');

-- rider 3 leaves → rider 4 promoted
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select promoted from public.rsvp('fe000000-0000-4000-8000-000000000001', 'leave')), array['f0000000-0000-4000-8000-000000000004'::uuid], 'leaving promotes the first waitlisted rider');
select is((select my_status from public.event_stats('fe000000-0000-4000-8000-000000000001')), 'left', 'the leaver is marked left');
select is((select count(*)::int from public.event_attendees where event_id = 'fe000000-0000-4000-8000-000000000001' and user_id <> 'f0000000-0000-4000-8000-000000000003'), 0, 'someone who left no longer sees other riders');

-- outsider: counts only
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select is((select going from public.event_stats('fe000000-0000-4000-8000-000000000001')), 3, 'outsiders see the going count');
select is((select count(*)::int from public.event_attendees where event_id = 'fe000000-0000-4000-8000-000000000001'), 0, 'outsiders cannot list attendees');

-- approval flow (unlisted ride)
select is((select status from public.rsvp('fe000000-0000-4000-8000-000000000002', 'going')), 'pending', 'approval-required ride → pending');
select throws_ok($$ select public.host_decide('fe000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000005', true) $$,
  'P0001', 'NOT_HOST', 'riders cannot approve themselves');
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is(public.host_decide('fe000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000005', false, 'Group is full of beginners'), 'declined', 'host declines with a reason');
select throws_ok($$ select public.rsvp('fe000000-0000-4000-8000-000000000001', 'going') $$, 'P0001', 'HOST_CANNOT_RSVP', 'the host cannot RSVP to their own ride');
select set_config('request.jwt.claims', '{"sub":"f0000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select is((select my_decline_reason from public.event_stats('fe000000-0000-4000-8000-000000000002')), 'Group is full of beginners', 'the declined rider sees the reason');
select throws_ok($$ select public.rsvp('fe000000-0000-4000-8000-000000000002', 'going') $$, 'P0001', 'DECLINED', 'a declined rider cannot re-apply alone');

-- discovery
select is((select count(*)::int from public.discover_events(33.6844, 73.0479, 50) d where (d.event->>'id') like 'fe000000-%'), 1, 'near Islamabad: only the public Islamabad ride (unlisted excluded, Lahore too far)');
select is((select count(*)::int from public.discover_events(null, null, 50) d where (d.event->>'id') like 'fe000000-%'), 2, 'no location: all public rides');
select is((select count(*)::int from public.discover_events(null, null, 50, now(), now() + interval '60 days', 'spirited') d where (d.event->>'id') like 'fe000000-%'), 1, 'pace filter');
select is((select count(*)::int from public.discover_events(null, null, 50, now(), now() + interval '60 days', null, null, 'liberty') d where (d.event->>'id') like 'fe000000-%'), 1, 'text search matches the meeting point');
reset role;

-- share card: public without login, private never (codes read as admin first; anon cannot read events)
select set_config('t.code2', (select share_code from public.events where id = 'fe000000-0000-4000-8000-000000000002'), true);
select set_config('t.code3', (select share_code from public.events where id = 'fe000000-0000-4000-8000-000000000003'), true);
update public.events set visibility = 'private' where id = 'fe000000-0000-4000-8000-000000000003';
set local role anon;
select is((select title from public.event_share_card(current_setting('t.code2'))), 'Approval run', 'an unlisted ride has a public link preview');
select is((select count(*)::int from public.event_share_card(current_setting('t.code3'))), 0, 'a private ride has no public preview');
reset role;

select * from finish();
rollback;
