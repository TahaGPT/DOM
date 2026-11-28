-- F1.5: emergency_contacts, test_messages, max-5 trigger, owner-only RLS, delete_user_data update
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. emergency_contacts table
create table public.emergency_contacts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 80),
  phone_e164    text not null check (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  relationship  text check (relationship is null or char_length(relationship) <= 40),
  sort_order    int not null default 0,
  sms_enabled   boolean not null default true,
  help_circle   boolean not null default true,
  deleted_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table public.emergency_contacts is 'Rider emergency & Help Circle contacts (F1.5). Private: owner-only RLS.';

create index emergency_contacts_user_idx
  on public.emergency_contacts (user_id, sort_order)
  where deleted_at is null;

create trigger emergency_contacts_updated_at
  before update on public.emergency_contacts
  for each row execute procedure public.set_updated_at();

-- 2. Enforce max 5 active contacts per user (insert and soft-delete restore)
create or replace function public.check_emergency_contact_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  -- Skip check if the row is being soft-deleted or stays deleted
  if new.deleted_at is not null then
    return new;
  end if;

  -- On update, only check when restoring a previously deleted row
  if tg_op = 'UPDATE' and old.deleted_at is null then
    return new;
  end if;

  select count(*) into v_count
  from public.emergency_contacts
  where user_id = new.user_id and deleted_at is null;

  if v_count >= 5 then
    raise exception 'MAX_EMERGENCY_CONTACTS' using
      hint = 'You can add up to 5 emergency contacts.';
  end if;

  return new;
end;
$$;

create trigger enforce_emergency_contact_limit
  before insert or update on public.emergency_contacts
  for each row execute procedure public.check_emergency_contact_limit();

-- 3. RLS for emergency_contacts (owner-only)
alter table public.emergency_contacts enable row level security;

create policy "emergency_contacts: owner select"
  on public.emergency_contacts for select
  using (auth.uid() = user_id);

create policy "emergency_contacts: owner insert"
  on public.emergency_contacts for insert
  with check (auth.uid() = user_id);

create policy "emergency_contacts: owner update"
  on public.emergency_contacts for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "emergency_contacts: owner delete"
  on public.emergency_contacts for delete
  using (auth.uid() = user_id);

revoke all on public.emergency_contacts from anon, authenticated;
grant select, insert, update, delete on public.emergency_contacts to authenticated;

-- 4. test_messages table (F1.5 test SMS rate-limit & delivery status)
create table public.test_messages (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  contact_id    uuid references public.emergency_contacts (id) on delete set null,
  to_e164       text not null,
  body          text not null,
  provider_sid  text,
  status        text not null default 'sending' check (status in ('sending', 'delivered', 'failed')),
  created_at    timestamptz not null default now()
);

create index test_messages_user_day_idx
  on public.test_messages (user_id, created_at desc);

alter table public.test_messages enable row level security;

create policy "test_messages: owner select"
  on public.test_messages for select
  using (auth.uid() = user_id);

revoke all on public.test_messages from anon, authenticated;
grant select on public.test_messages to authenticated;

-- 5. Extend delete_user_data(target uuid) cleanly
create or replace function public.delete_user_data(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.test_messages where user_id = target;
  delete from public.emergency_contacts where user_id = target;
  delete from public.bikes where user_id = target;
  delete from public.user_safety_settings where user_id = target;
  delete from public.push_tokens where user_id = target;
  delete from public.profiles where id = target;
end;
$$;

revoke execute on function public.delete_user_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_user_data(uuid) to service_role;

