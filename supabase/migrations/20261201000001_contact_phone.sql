-- F1.2 addendum — the rider's own mobile number, for riders who sign in with email or Google (no number on the login).
-- It is used only in emergency texts and the rider-down "Call" button, so the people helping can reach the rider.
-- It is NOT verified, so it is never used to find a rider's account (push_tokens_for_phones reads auth.users.phone only)
-- and never appears in public_profiles.

alter table public.profiles
  add column if not exists contact_phone text
  check (contact_phone is null or contact_phone ~ '^\+[1-9][0-9]{7,14}$');

comment on column public.profiles.contact_phone is 'Rider''s own number (E.164), unverified, private. Emergency messages only; never used for account matching.';

-- the table already limits writes to specific columns (F1.2): add this one for the owner
grant update (contact_phone) on public.profiles to authenticated;
