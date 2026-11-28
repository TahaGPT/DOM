-- F1.5: emergency_contacts RLS (owner-only), max 5 enforced, help_circle toggle, test_messages RLS, delete_user_data cleanup.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at)
values ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000091', now(), now()),
       ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000092', now(), now());

-- ─── 1–3. Invalid E.164 rejected; Alice can insert 5; 6th is rejected ────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

-- Test CHECK constraint while Alice has < 5 contacts (trigger runs before CHECK)
select throws_ok($$
  insert into public.emergency_contacts (user_id, name, phone_e164)
  values ('11111111-1111-1111-1111-111111111111', 'Bad', '03001234567')
$$, '23514', null, 'non-E.164 phone is rejected');

select lives_ok($$
  insert into public.emergency_contacts (user_id, name, phone_e164, relationship, sort_order)
  values
    ('11111111-1111-1111-1111-111111111111', 'Contact 1', '+923001112201', 'Brother', 0),
    ('11111111-1111-1111-1111-111111111111', 'Contact 2', '+923001112202', 'Wife', 1),
    ('11111111-1111-1111-1111-111111111111', 'Contact 3', '+923001112203', 'Friend', 2),
    ('11111111-1111-1111-1111-111111111111', 'Contact 4', '+923001112204', null, 3),
    ('11111111-1111-1111-1111-111111111111', 'Contact 5', '+923001112205', null, 4)
$$, 'alice can insert up to 5 emergency contacts');

select throws_like($$
  insert into public.emergency_contacts (user_id, name, phone_e164, sort_order)
  values ('11111111-1111-1111-1111-111111111111', 'Contact 6', '+923001112206', 5)
$$, '%MAX_EMERGENCY_CONTACTS%', '6th active contact is rejected');

-- ─── 4–5. Soft-deleting frees a slot; help_circle defaults to true ────────────
update public.emergency_contacts
set deleted_at = now()
where user_id = '11111111-1111-1111-1111-111111111111' and name = 'Contact 5';

select lives_ok($$
  insert into public.emergency_contacts (user_id, name, phone_e164, sort_order)
  values ('11111111-1111-1111-1111-111111111111', 'Contact 6', '+923001112206', 5)
$$, 'alice can add a new contact after soft-deleting one');

select is(
  (select help_circle from public.emergency_contacts where user_id = '11111111-1111-1111-1111-111111111111' and name = 'Contact 1'),
  true,
  'help_circle defaults to true'
);

-- Soft-delete Contact 6 so Alice has 4 active contacts (tests RLS 42501 before limit trigger)
update public.emergency_contacts
set deleted_at = now()
where user_id = '11111111-1111-1111-1111-111111111111' and name = 'Contact 6';

-- ─── 6–8. Bob cannot see or insert for Alice; Bob can insert his own ─────────
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select is(
  (select count(*)::int from public.emergency_contacts where user_id = '11111111-1111-1111-1111-111111111111'),
  0,
  'bob cannot see alices emergency contacts'
);

select throws_ok($$
  insert into public.emergency_contacts (user_id, name, phone_e164)
  values ('11111111-1111-1111-1111-111111111111', 'Spoof', '+923001112299')
$$, '42501', null, 'bob cannot insert contact for alice');

select lives_ok($$
  insert into public.emergency_contacts (user_id, name, phone_e164)
  values ('22222222-2222-2222-2222-222222222222', 'Bobs Contact', '+923009998877')
$$, 'bob can insert his own emergency contact');

-- ─── 9. anon cannot read emergency_contacts ──────────────────────────────────
reset role;
set local role anon;
select throws_ok($$ select * from public.emergency_contacts $$, '42501', null, 'anon cannot read emergency_contacts');
reset role;

-- ─── 10–11. delete_user_data removes contacts + test_messages cleanly ────────
insert into public.test_messages (user_id, to_e164, body, status)
values ('11111111-1111-1111-1111-111111111111', '+923001112201', 'DOM ALERT (Test)', 'delivered');

select public.delete_user_data('11111111-1111-1111-1111-111111111111');

select is(
  (select count(*)::int from public.emergency_contacts where user_id = '11111111-1111-1111-1111-111111111111'),
  0,
  'delete_user_data removes emergency_contacts'
);
select is(
  (select count(*)::int from public.test_messages where user_id = '11111111-1111-1111-1111-111111111111'),
  0,
  'delete_user_data removes test_messages'
);

select * from finish();
rollback;
