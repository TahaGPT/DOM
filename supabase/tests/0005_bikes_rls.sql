-- F1.4: bikes RLS (owner-only), one primary per owner, the 10-bike guard, and delete_user_data cleanup.  Run: pnpm test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, instance_id, aud, role, phone, created_at, updated_at)
values ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000097', now(), now()),
       ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '920000000098', now(), now());

-- ─── 1–3. Alice inserts bikes up to the guard, sees only hers ─
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select lives_ok($$
  insert into public.bikes (user_id, make, model, year, fuel_type, odometer_km, is_primary)
  values ('11111111-1111-1111-1111-111111111111', 'Honda', 'CG 125', 2021, 'petrol', 0, true)
$$, 'alice can insert first bike');

select lives_ok($$
  insert into public.bikes (user_id, make, model, year, fuel_type, odometer_km, is_primary)
  select '11111111-1111-1111-1111-111111111111', 'Yamaha', 'YBR 125', 2022, 'petrol', 0, false from generate_series(1, 9)
$$, 'everything is free: alice can keep more than one bike (10 in all)');

select throws_like($$
  insert into public.bikes (user_id, make, model, year, fuel_type, odometer_km, is_primary)
  values ('11111111-1111-1111-1111-111111111111', 'Suzuki', 'GS 150', 2022, 'petrol', 0, false)
$$, '%BIKE_LIMIT%', 'an 11th bike is refused (abuse guard, not a paywall)');

select is(
  (select count(*)::int from public.bikes where user_id = '11111111-1111-1111-1111-111111111111'),
  10,
  'alice sees exactly her 10 bikes'
);

-- ─── 4–7. Bob cannot see Alice's bike; inserts his own; single primary check ──
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select is(
  (select count(*)::int from public.bikes where user_id = '11111111-1111-1111-1111-111111111111'),
  0,
  'bob cannot see alices bikes'
);

select lives_ok($$
  insert into public.bikes (user_id, make, model, year, fuel_type, odometer_km, is_primary)
  values ('22222222-2222-2222-2222-222222222222', 'Suzuki', 'GS 150', 2020, 'petrol', 500, true)
$$, 'bob can insert his first bike');

update public.bikes set deleted_at = now() where user_id = '22222222-2222-2222-2222-222222222222';

select lives_ok($$
  insert into public.bikes (user_id, make, model, year, fuel_type, odometer_km, is_primary)
  values ('22222222-2222-2222-2222-222222222222', 'Jolta', 'JE-70L', 2023, 'ev', 0, true)
$$, 'bob can insert second bike after soft-deleting first');

select throws_ok($$
  update public.bikes set deleted_at = null, is_primary = true
  where user_id = '22222222-2222-2222-2222-222222222222' and make = 'Suzuki'
$$, '23505', null, 'cannot have two primary bikes for same user');

-- ─── 8–10. Soft-delete, re-insert, and registration number privacy ────────────
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select lives_ok($$
  update public.bikes set deleted_at = now() where user_id = '11111111-1111-1111-1111-111111111111'
$$, 'alice can soft-delete her bike');

select lives_ok($$
  insert into public.bikes (user_id, make, model, year, fuel_type, odometer_km, is_primary)
  values ('11111111-1111-1111-1111-111111111111', 'United', 'US 70', 2022, 'petrol', 100, true)
$$, 'alice can add a new bike after soft-deleting the previous one');

update public.bikes set reg_number = 'ABC-123'
where user_id = '11111111-1111-1111-1111-111111111111' and deleted_at is null;

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select is(
  (select count(*)::int from public.bikes where user_id = '11111111-1111-1111-1111-111111111111' and reg_number is not null),
  0,
  'bob cannot read alices registration number'
);

-- ─── 11. delete_user_data removes bikes cleanly ───────────────────────────────
reset role;
select public.delete_user_data('11111111-1111-1111-1111-111111111111');
select is(
  (select count(*)::int from public.bikes where user_id = '11111111-1111-1111-1111-111111111111'),
  0,
  'delete_user_data removes the riders bikes'
);

select * from finish();
rollback;
