-- F1.2 — profiles: one row per auth user, created by trigger. Private by default (RLS); the fields other riders may
-- see (name, avatar, city) are exposed only through the public_profiles view.

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text check (char_length(display_name) between 1 and 40),
  avatar_url    text check (char_length(avatar_url) <= 500),
  city          text check (char_length(city) <= 60),
  language      text not null default 'en' check (language in ('en', 'ur')),
  onboarded_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table public.profiles is 'Rider profile (F1.2). Private: readable/updatable only by its owner. Public fields via public_profiles.';
comment on column public.profiles.onboarded_at is 'Set when onboarding finishes (F1.3); null routes the app to onboarding.';

alter table public.profiles enable row level security;

create policy "riders read their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "riders update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- No insert/delete policies: rows are created by the trigger below and removed with the auth user (cascade).
-- Column-level grants: riders can never change id / created_at / updated_at themselves.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, avatar_url, city, language, onboarded_at) on public.profiles to authenticated;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- New auth user → profile row. security definer because the auth service role has no rights on public.profiles.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Public fields only. Owned by postgres, so it reads past RLS on purpose; signed-in riders only (no anon scraping).
create view public.public_profiles
  with (security_barrier = true)
  as select id, display_name, avatar_url, city from public.profiles;

comment on view public.public_profiles is 'Fields any signed-in rider may see about another (F1.2). Never add phone, language or timestamps.';

revoke all on public.public_profiles from anon, authenticated;
grant select on public.public_profiles to authenticated;

-- Account deletion (F1.2). Called only by the delete-account Edge Function with the service role.
-- Each later feature that stores private rider data adds its delete/anonymise step here (contacts F1.5,
-- bikes F1.4, incidents F3.2, activities F2.5 are anonymised rather than deleted). Idempotent.
create or replace function public.delete_user_data(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.profiles where id = target;
end;
$$;

revoke execute on function public.delete_user_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_user_data(uuid) to service_role;
