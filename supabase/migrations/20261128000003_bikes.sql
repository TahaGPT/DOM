-- F1.4: bikes table, storage buckets, Pro gate trigger, delete_user_data update
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. bikes table
create table public.bikes (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  make          text not null check (char_length(make) >= 1 and char_length(make) <= 60),
  model         text not null check (char_length(model) >= 1 and char_length(model) <= 60),
  year          smallint not null check (year >= 1970 and year <= 2027),
  fuel_type     text not null check (fuel_type in ('petrol', 'ev')),
  -- petrol: litres (2–300); EV: km range (1–9999)
  tank_litres   numeric(6,2) check (fuel_type = 'ev' or (tank_litres >= 2 and tank_litres <= 300)),
  range_km      numeric(7,1) check (fuel_type = 'petrol' or (range_km >= 1 and range_km <= 9999)),
  odometer_km   numeric(9,1) not null default 0 check (odometer_km >= 0),
  -- optional "more details" fields
  engine_cc     smallint check (engine_cc is null or (engine_cc >= 50 and engine_cc <= 2500)),
  nickname      text check (nickname is null or char_length(nickname) <= 40),
  reg_number    text check (reg_number is null or char_length(reg_number) <= 20),
  colour        text check (colour is null or char_length(colour) <= 30),
  photo_path    text,  -- Storage path, e.g. bikes/<user_id>/<bike_id>
  is_primary    boolean not null default false,
  -- soft-delete support
  deleted_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Only one primary bike per owner at a time
create unique index bikes_primary_per_user
  on public.bikes (user_id)
  where (is_primary = true and deleted_at is null);

-- Index for per-user queries
create index bikes_user_id_idx on public.bikes (user_id) where deleted_at is null;

-- updated_at trigger
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

create trigger bikes_updated_at
  before update on public.bikes
  for each row execute procedure public.set_updated_at();

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Pro gate: free tier limit = 1 active bike per user
-- Uses subscriptions mirror table if it exists; otherwise defaults to 1.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.check_bike_limit()
returns trigger language plpgsql security definer as $$
declare
  v_limit   int := 1;  -- default free-tier limit (F7.3 will update subscriptions)
  v_count   int;
begin
  -- respect Pro subscription if the mirror table exists
  begin
    select coalesce(max(bike_limit), 1) into v_limit
    from public.subscriptions where user_id = new.user_id;
  exception when undefined_table then
    v_limit := 1;
  end;

  select count(*) into v_count
  from public.bikes
  where user_id = new.user_id and deleted_at is null;

  if v_count >= v_limit then
    -- Soft gate: raise an exception with a stable code the app can detect
    raise exception 'PRO_LIMIT_BIKES' using
      hint = format('Free tier allows %s bike(s). Upgrade to Pro for unlimited bikes.', v_limit);
  end if;
  return new;
end; $$;

create trigger enforce_bike_limit
  before insert on public.bikes
  for each row execute procedure public.check_bike_limit();

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. RLS
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.bikes enable row level security;

-- owner can read their own bikes (including soft-deleted, so the app can undo)
create policy "bikes: owner select"
  on public.bikes for select
  using (auth.uid() = user_id);

-- owner can insert (trigger already enforces the limit)
create policy "bikes: owner insert"
  on public.bikes for insert
  with check (auth.uid() = user_id);

-- owner can update their own bikes
create policy "bikes: owner update"
  on public.bikes for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- owner can hard-delete (soft-delete is an update; hard-delete for data wipe)
create policy "bikes: owner delete"
  on public.bikes for delete
  using (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Storage buckets
-- ─────────────────────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true),
       ('bikes', 'bikes', false)
on conflict (id) do nothing;

-- avatars: anyone can read (public CDN); only the owner can write their folder
create policy "avatars: public read"
  on storage.objects for select
  using (bucket_id = 'avatars');

create policy "avatars: owner write"
  on storage.objects for insert
  with check (bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "avatars: owner update"
  on storage.objects for update
  using (bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "avatars: owner delete"
  on storage.objects for delete
  using (bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1]);

-- bikes: owner only
create policy "bikes: owner read"
  on storage.objects for select
  using (bucket_id = 'bikes' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "bikes: owner write"
  on storage.objects for insert
  with check (bucket_id = 'bikes' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "bikes: owner update"
  on storage.objects for update
  using (bucket_id = 'bikes' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "bikes: owner delete"
  on storage.objects for delete
  using (bucket_id = 'bikes' and auth.uid()::text = (storage.foldername(name))[1]);

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Add bikes to delete_user_data()
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.delete_user_data(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.bikes where user_id = target;
  delete from public.user_safety_settings where user_id = target;
  delete from public.push_tokens where user_id = target;
  delete from public.profiles where id = target;
end;
$$;

revoke execute on function public.delete_user_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_user_data(uuid) to service_role;

