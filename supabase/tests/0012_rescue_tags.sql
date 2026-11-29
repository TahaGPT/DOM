-- pgTAP tests for rescue_tags, rescue_tag_scans, get_rescue_tag_by_token RPC & delete_user_data (F3.8)
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

-- ── helpers ───────────────────────────────────────────────────────────────────
insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000095', now(), now()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000096', now(), now())
on conflict do nothing;

insert into public.profiles (id, display_name)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'Ali Raza')
on conflict (id) do update set display_name = excluded.display_name;

insert into public.emergency_contacts (id, user_id, name, phone_e164, sort_order)
values
  ('11111111-1111-1111-1111-111111111111'::uuid, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'Ammi', '+923001111111', 0),
  ('22222222-2222-2222-2222-222222222222'::uuid, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'Hidden Contact', '+923002222222', 1)
on conflict do nothing;

insert into public.rescue_tags (id, rider_id, token, show_contacts, medical_note, active)
values
  ('33333333-3333-3333-3333-333333333333'::uuid,
   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid,
   'rt_active_token_22chars',
   array['11111111-1111-1111-1111-111111111111'::uuid],
   'O+ blood, penicillin allergy',
   true),
  ('44444444-4444-4444-4444-444444444444'::uuid,
   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid,
   'rt_inactive_tok_22chrs',
   array['11111111-1111-1111-1111-111111111111'::uuid],
   'Should not be visible',
   false);

insert into public.rescue_tags (id, rider_id, token, show_contacts, medical_note, active, revoked_at)
values
  ('55555555-5555-5555-5555-555555555555'::uuid,
   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid,
   'rt_revoked_tok_22chars',
   array['11111111-1111-1111-1111-111111111111'::uuid],
   'Revoked',
   true,
   now());

-- ── test 1 & 2: anon cannot read tables directly ──────────────────────────────
set local role anon;
select throws_ok($$ select * from public.rescue_tags $$, '42501', null, 'anon: cannot read rescue_tags');
select throws_ok($$ select * from public.rescue_tag_scans $$, '42501', null, 'anon: cannot read rescue_tag_scans');

-- ── test 3: anon RPC returns only allowed fields for active token ─────────────
select is(
  (select first_name from public.get_rescue_tag_by_token('rt_active_token_22chars')),
  'Ali',
  'RPC returns first name only'
);

select is(
  (select jsonb_array_length(contacts) from public.get_rescue_tag_by_token('rt_active_token_22chars')),
  1,
  'RPC returns only chosen contacts (excludes unchosen)'
);

-- ── test 4 & 5: inactive and revoked tokens return nothing ────────────────────
select is(
  (select count(*)::int from public.get_rescue_tag_by_token('rt_inactive_tok_22chrs')),
  0,
  'RPC returns nothing for inactive token'
);

select is(
  (select count(*)::int from public.get_rescue_tag_by_token('rt_revoked_tok_22chars')),
  0,
  'RPC returns nothing for revoked token'
);
reset role;

-- ── test 7: other authenticated user cannot read rider rescue_tags ────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.rescue_tags),
  0,
  'other user: cannot read rescue_tags'
);

-- ── test 8: rider can read own rescue_tags & scans logged by RPC ──────────────
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.rescue_tags where rider_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid),
  3,
  'rider: can read own rescue_tags'
);

select is(
  (select count(*)::int from public.rescue_tag_scans where tag_id = '33333333-3333-3333-3333-333333333333'::uuid),
  2,
  'rider: can read scans logged by RPC'
);
reset role;

-- ── test 10: delete_user_data removes rescue_tags and rescue_tag_scans ────────
select public.delete_user_data('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid);
select is(
  (select count(*)::int from public.rescue_tags where rider_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid),
  0,
  'delete_user_data removes rescue_tags'
);

select * from finish();
rollback;

