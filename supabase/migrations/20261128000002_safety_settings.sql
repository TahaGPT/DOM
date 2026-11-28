-- F1.3 — user_safety_settings: crash detection opt-in, sensitivity, and Android auto-dial preference.
-- Owner-only (RLS). Also extends public.delete_user_data() so Delete account removes safety settings cleanly.

create table public.user_safety_settings (
  user_id                   uuid primary key references auth.users (id) on delete cascade,
  crash_detection_enabled   boolean not null default true,
  sensitivity               text not null default 'medium' check (sensitivity in ('low', 'medium', 'high')),
  auto_dial_enabled         boolean not null default false,
  emergency_number_override text check (emergency_number_override is null or char_length(emergency_number_override) between 3 and 20),
  region                    text not null default 'PK' check (char_length(region) between 2 and 8),
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

comment on table public.user_safety_settings is 'Rider crash-detection and auto-dial settings (F1.3). Private: owner-only RLS.';
comment on column public.user_safety_settings.auto_dial_enabled is 'Explicit opt-in (default OFF). Only used on Android.';

alter table public.user_safety_settings enable row level security;

create policy "riders read their own safety settings"
  on public.user_safety_settings for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "riders insert their own safety settings"
  on public.user_safety_settings for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "riders update their own safety settings"
  on public.user_safety_settings for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "riders delete their own safety settings"
  on public.user_safety_settings for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.user_safety_settings from anon, authenticated;
grant select, insert, update, delete on public.user_safety_settings to authenticated;

create trigger user_safety_settings_touch_updated_at
  before update on public.user_safety_settings
  for each row execute function public.touch_updated_at();

create or replace function public.delete_user_data(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.user_safety_settings where user_id = target;
  delete from public.push_tokens where user_id = target;
  delete from public.profiles where id = target;
end;
$$;

revoke execute on function public.delete_user_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_user_data(uuid) to service_role;

