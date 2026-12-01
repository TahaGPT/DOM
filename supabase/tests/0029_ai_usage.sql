-- F6.4: the monthly chat counter. Atomic, capped, per rider and month; riders can read their own count but never change it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) values
  ('f8000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a1@example.com', now(), now()),
  ('f8000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a2@example.com', now(), now());

select is((select used from public.ai_consume_chat('f8000000-0000-4000-8000-000000000001', '2026-12', 5)), 1, 'the first conversation counts as 1');
select is((select allowed from public.ai_consume_chat('f8000000-0000-4000-8000-000000000001', '2026-12', 5)), true, 'the second is allowed');
select public.ai_consume_chat('f8000000-0000-4000-8000-000000000001', '2026-12', 5);
select public.ai_consume_chat('f8000000-0000-4000-8000-000000000001', '2026-12', 5);
select is((select used from public.ai_consume_chat('f8000000-0000-4000-8000-000000000001', '2026-12', 5)), 5, 'the fifth is allowed and counts 5');
select is((select allowed from public.ai_consume_chat('f8000000-0000-4000-8000-000000000001', '2026-12', 5)), false, 'the sixth is refused');
select is((select used from public.ai_consume_chat('f8000000-0000-4000-8000-000000000001', '2026-12', 5)), 5, 'refusals do not push the count past the limit');
select is((select allowed from public.ai_consume_chat('f8000000-0000-4000-8000-000000000001', '2027-01', 5)), true, 'a new month starts again');
select is((select allowed from public.ai_consume_chat('f8000000-0000-4000-8000-000000000002', '2026-12', 5)), true, 'another rider is not affected');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"f8000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select chats from public.ai_chat_usage where month = '2026-12'), 5, 'a rider can read their own count');
select is((select count(*)::int from public.ai_chat_usage where user_id <> 'f8000000-0000-4000-8000-000000000001'), 0, 'but not anyone else''s');
select throws_ok($$ select * from public.ai_consume_chat('f8000000-0000-4000-8000-000000000001', '2026-12', 999) $$, '42501', null, 'and cannot call the counter themselves to reset or raise the limit');

select * from finish();
rollback;
