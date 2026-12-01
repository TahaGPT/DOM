-- F5.3: community spots, reports, trust, auto-hide, check-ins. Test data sits at lat 20 / lng 20 (open sea).
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) values
       ('f6000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'u1@example.com', now(), now()),
       ('f6000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'u2@example.com', now(), now()),
       ('f6000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'u3@example.com', now(), now()),
       ('f6000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'u4@example.com', now(), now()),
       ('f6000000-0000-4000-8000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'u5@example.com', now(), now());

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f6000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
create temp table t (k text primary key, v uuid);
grant all on t to authenticated;
insert into t select 'spot', public.add_community_spot('tyre', '  Ali Puncture  ', 20, 20, '+923001234567', 'under the bridge', null);
select is((select name from public.pois where id = (select v from t where k = 'spot')), 'Ali Puncture', 'a spot is added with a trimmed name');
select is((select source || '/' || status from public.pois where id = (select v from t where k = 'spot')), 'community/active', 'it is visible straight away, as a community spot');
select throws_ok($$ select public.add_community_spot('hospital', 'Nope', 20, 20) $$, '22023', 'BAD_CATEGORY', 'hospitals cannot be added by riders');
select throws_ok($$ select public.add_community_spot('tyre', 'x', 20, 20) $$, '22023', 'BAD_NAME', 'a one-letter name is refused');
select throws_ok($$ select public.add_community_spot('tyre', 'Total harami shop', 20, 20) $$, '22023', 'NOT_ALLOWED_TEXT', 'abusive text is refused');
select lives_ok($$ select public.add_community_spot('fuel', 'Two', 20.1, 20), public.add_community_spot('fuel', 'Three', 20.2, 20), public.add_community_spot('fuel', 'Four', 20.3, 20), public.add_community_spot('fuel', 'Five', 20.4, 20) $$, 'five a day are allowed');
select throws_ok($$ select public.add_community_spot('fuel', 'Six', 20.5, 20) $$, '54000', 'RATE_LIMITED', 'the sixth in a day is refused');
select is((select public.my_spot_count()), 5, 'the contributions count');
select is((select count(*)::int from public.community_duplicates(20.00001, 20, 'tyre')), 1, 'a spot within 40 m is offered as a duplicate');
select is((select count(*)::int from public.community_duplicates(20.01, 20, 'tyre')), 0, '… and one 1 km away is not');
select throws_ok($$ select public.report_place((select v from t where k = 'spot'), 'confirm') $$, '42501', 'OWN_SPOT', 'you cannot confirm your own spot');

select set_config('request.jwt.claims', '{"sub":"f6000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select lives_ok($$ select public.report_place((select v from t where k = 'spot'), 'confirm'), public.report_place((select v from t where k = 'spot'), 'confirm') $$, 'confirming twice on one day is harmless');
select is((select confirm_count from public.pois_nearby(20, 20, 'tyre', 5, 5) limit 1), 1, 'the same rider counts once');
select is((select count(*)::int from public.community_spot_reports), 1, 'a rider sees only their own reports');
select set_config('request.jwt.claims', '{"sub":"f6000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select public.report_place((select v from t where k = 'spot'), 'confirm');
select set_config('request.jwt.claims', '{"sub":"f6000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select public.report_place((select v from t where k = 'spot'), 'confirm');
select is((select confirm_count from public.pois_nearby(20, 20, 'tyre', 5, 5) limit 1), 3, 'three different riders confirm it');

select throws_ok($$ select public.check_in_place((select v from t where k = 'spot'), 'open', 20.01, 20) $$, '22023', 'TOO_FAR', 'check-in is refused from 1 km away');
select lives_ok($$ select public.check_in_place((select v from t where k = 'spot'), 'open', 20.0005, 20) $$, 'check-in works within 150 m');
select throws_ok($$ select public.check_in_place((select v from t where k = 'spot'), 'closed', 20.0005, 20) $$, '54000', 'ALREADY_CHECKED_IN', 'only one an hour');
select is((select checkin_state from public.pois_nearby(20, 20, 'tyre', 5, 5) limit 1), 'open', 'the list shows the recent check-in');

-- three different riders say closed: hidden
select set_config('request.jwt.claims', '{"sub":"f6000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select public.report_place((select v from t where k = 'spot'), 'closed');
select set_config('request.jwt.claims', '{"sub":"f6000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select public.report_place((select v from t where k = 'spot'), 'closed');
select set_config('request.jwt.claims', '{"sub":"f6000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select public.report_place((select v from t where k = 'spot'), 'closed');
select is((select count(*)::int from public.pois_nearby(20, 20, 'tyre', 5, 5)), 0, 'three "closed" reports hide the spot');

reset role;
select public.delete_user_data('f6000000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.pois where created_by is not null and created_by = 'f6000000-0000-4000-8000-000000000001'), 0, 'deleting the author keeps the spot but forgets who added it');

select * from finish();
rollback;
