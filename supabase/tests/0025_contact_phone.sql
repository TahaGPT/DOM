-- F1.2 addendum: contact_phone is private to its owner, validated, and never shown to other riders.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
values ('c5000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@example.com', now(), now()),
       ('c5000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b@example.com', now(), now());

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c5000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select lives_ok($$ update public.profiles set contact_phone = '+923001234567' where id = 'c5000000-0000-4000-8000-000000000001' $$, 'a rider saves their own number');
select throws_ok($$ update public.profiles set contact_phone = '03001234567' where id = 'c5000000-0000-4000-8000-000000000001' $$, '23514', null, 'a number without +country is refused');
select throws_ok($$ update public.profiles set contact_phone = '+92 300 1234567' where id = 'c5000000-0000-4000-8000-000000000001' $$, '23514', null, 'spaces are refused (the app stores E.164)');
select lives_ok($$ update public.profiles set contact_phone = null where id = 'c5000000-0000-4000-8000-000000000001' $$, 'the number can be removed');
update public.profiles set contact_phone = '+923001234567' where id = 'c5000000-0000-4000-8000-000000000001';

select set_config('request.jwt.claims', '{"sub":"c5000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*)::int from public.profiles where contact_phone is not null), 0, 'another rider cannot read it');
update public.profiles set contact_phone = '+923009999999' where id = 'c5000000-0000-4000-8000-000000000001';
select is((select count(*)::int from public.public_profiles where id::text like 'c5000000-%'), 2, 'public profiles still list riders…');
select ok(not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'public_profiles' and column_name = 'contact_phone'), '… without the number');
reset role;
select is((select contact_phone from public.profiles where id = 'c5000000-0000-4000-8000-000000000001'), '+923001234567', 'another rider could not change it');

select * from finish();
rollback;
