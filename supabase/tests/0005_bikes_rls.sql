-- pgTAP tests for F1.4 bikes RLS: owner-only access, one primary per owner, free limit
begin;
select plan(10);

-- ─── helpers ──────────────────────────────────────────────────────────────────
-- create two test users
select tests.create_supabase_user('alice', 'alice@test.com');
select tests.create_supabase_user('bob',   'bob@test.com');

-- ─── 1. Alice can insert a bike ───────────────────────────────────────────────
select tests.authenticate_as('alice');
select lives_ok(
  $$insert into public.bikes(user_id, make, model, year, fuel_type, odometer_km, is_primary)
    values (tests.get_supabase_uid('alice'), 'Honda', 'CG 125', 2021, 'petrol', 0, true)$$,
  'alice can insert first bike'
);

-- ─── 2. Free limit: Alice cannot insert a second bike ─────────────────────────
select throws_like(
  $$insert into public.bikes(user_id, make, model, year, fuel_type, odometer_km, is_primary)
    values (tests.get_supabase_uid('alice'), 'Yamaha', 'YBR 125', 2022, 'petrol', 0, false)$$,
  '%PRO_LIMIT_BIKES%',
  'alice cannot insert second bike on free tier'
);

-- ─── 3. Alice can read her own bike ───────────────────────────────────────────
select is(
  (select count(*) from public.bikes where user_id = tests.get_supabase_uid('alice')),
  1::bigint,
  'alice sees exactly her 1 bike'
);

-- ─── 4. Bob cannot see Alice's bike ───────────────────────────────────────────
select tests.authenticate_as('bob');
select is(
  (select count(*) from public.bikes where user_id = tests.get_supabase_uid('alice')),
  0::bigint,
  'bob cannot see alices bikes'
);

-- ─── 5. Bob can insert his own bike ───────────────────────────────────────────
select lives_ok(
  $$insert into public.bikes(user_id, make, model, year, fuel_type, odometer_km, is_primary)
    values (tests.get_supabase_uid('bob'), 'Suzuki', 'GS 150', 2020, 'petrol', 500, true)$$,
  'bob can insert his first bike'
);

-- ─── 6. Only one primary per user ─────────────────────────────────────────────
-- Soft-delete Bob's first bike then insert a second
select tests.authenticate_as('bob');
update public.bikes set deleted_at = now() where user_id = tests.get_supabase_uid('bob');

select lives_ok(
  $$insert into public.bikes(user_id, make, model, year, fuel_type, odometer_km, is_primary)
    values (tests.get_supabase_uid('bob'), 'Jolta', 'JE-70L', 2023, 'ev', 0, true)$$,
  'bob can insert second bike after soft-deleting first (unique index ignores deleted)'
);

-- Now restore first bike and try to set it as primary too — unique index should fire
select throws_ok(
  $$update public.bikes set deleted_at = null, is_primary = true
    where user_id = tests.get_supabase_uid('bob') and make = 'Suzuki'$$,
  '23505',
  null,
  'cannot have two primary bikes for same user'
);

-- ─── 7. Bob cannot update Alice's bike ────────────────────────────────────────
select is(
  (select count(*) from public.bikes
   where user_id = tests.get_supabase_uid('alice')),
  0::bigint,
  'bob cannot read alices bike to update it'
);

-- ─── 8. Alice can soft-delete her own bike ────────────────────────────────────
select tests.authenticate_as('alice');
select lives_ok(
  $$update public.bikes set deleted_at = now()
    where user_id = tests.get_supabase_uid('alice')$$,
  'alice can soft-delete her bike'
);

-- ─── 9. After soft-delete Alice can insert again (limit counts only active) ───
select lives_ok(
  $$insert into public.bikes(user_id, make, model, year, fuel_type, odometer_km, is_primary)
    values (tests.get_supabase_uid('alice'), 'United', 'US 70', 2022, 'petrol', 100, true)$$,
  'alice can add a new bike after soft-deleting the previous one'
);

-- ─── 10. reg_number is never visible to other users ──────────────────────────
-- Alice adds reg_number; Bob must not be able to read it
update public.bikes set reg_number = 'ABC-123' where user_id = tests.get_supabase_uid('alice') and deleted_at is null;
select tests.authenticate_as('bob');
select is(
  (select count(*) from public.bikes where user_id = tests.get_supabase_uid('alice') and reg_number is not null),
  0::bigint,
  'bob cannot read alices registration number'
);

select * from finish();
rollback;

