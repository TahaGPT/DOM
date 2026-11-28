-- F1.6 — push_tokens: Expo push tokens per rider/device. Owner-only (RLS).
-- Also extends public.delete_user_data() so Delete account removes push tokens cleanly.

create table public.push_tokens (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  token       text not null check (char_length(token) between 1 and 512),
  platform    text not null check (platform in ('ios', 'android', 'web')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, token)
);

comment on table public.push_tokens is 'Expo push notification tokens (F1.6). Private: owner-only RLS.';

alter table public.push_tokens enable row level security;

create policy "riders read their own push tokens"
  on public.push_tokens for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "riders insert their own push tokens"
  on public.push_tokens for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "riders update their own push tokens"
  on public.push_tokens for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "riders delete their own push tokens"
  on public.push_tokens for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.push_tokens from anon, authenticated;
grant select, insert, update, delete on public.push_tokens to authenticated;

create trigger push_tokens_touch_updated_at
  before update on public.push_tokens
  for each row execute function public.touch_updated_at();

create or replace function public.delete_user_data(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.push_tokens where user_id = target;
  delete from public.profiles where id = target;
end;
$$;

revoke execute on function public.delete_user_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_user_data(uuid) to service_role;

