-- F2.1: activities table, privacy-trim trigger, RLS, delete_user_data update
-- ─────────────────────────────────────────────────────────────────────────────

create table public.activities (
  id              uuid primary key default gen_random_uuid(),
  client_id       uuid not null unique,
  user_id         uuid not null references auth.users (id) on delete cascade,
  bike_id         uuid references public.bikes (id) on delete set null,
  event_id        uuid,
  mode            text not null default 'solo' check (mode in ('solo', 'group')),
  started_at      timestamptz not null,
  ended_at        timestamptz not null,
  distance_m      int not null default 0 check (distance_m >= 0),
  moving_s        int not null default 0 check (moving_s >= 0),
  avg_kmh         numeric(5, 1) not null default 0 check (avg_kmh >= 0),
  max_kmh         numeric(5, 1) not null default 0 check (max_kmh >= 0),
  elev_gain_m     int not null default 0 check (elev_gain_m >= 0),
  polyline        text not null default '',
  path            extensions.geography(LineString, 4326),
  visibility      text not null default 'followers' check (visibility in ('public', 'followers', 'private')),
  privacy_trim_m  int not null default 300 check (privacy_trim_m between 0 and 2000),
  simulated       boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint activities_ended_after_started check (ended_at >= started_at)
);

comment on table public.activities is 'Recorded rides (F2.1). Owner full access; public rides readable by authenticated riders; privacy trim applied on non-private paths.';

create index activities_user_started_idx
  on public.activities (user_id, started_at desc);

create index activities_path_gist_idx
  on public.activities using gist (path);

create trigger activities_updated_at
  before update on public.activities
  for each row execute procedure public.set_updated_at();

-- Server-side privacy trim for non-private rides: drops first/last `privacy_trim_m` metres from `path`
create or replace function public.activities_apply_privacy_trim()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_len double precision;
  v_frac double precision;
begin
  if new.visibility = 'private' or new.path is null or new.privacy_trim_m <= 0 then
    return new;
  end if;

  v_len := extensions.st_length(new.path);
  if v_len <= (new.privacy_trim_m * 2) then
    new.path := null;
    return new;
  end if;

  v_frac := new.privacy_trim_m::double precision / v_len;
  new.path := extensions.st_linesubstring(
    new.path::extensions.geometry,
    v_frac,
    1.0::double precision - v_frac
  )::extensions.geography;
  return new;
end;
$$;

create trigger activities_privacy_trim
  before insert or update of path, visibility, privacy_trim_m on public.activities
  for each row execute procedure public.activities_apply_privacy_trim();

-- RLS
alter table public.activities enable row level security;

create policy "activities: owner select"
  on public.activities for select
  using (auth.uid() = user_id);

create policy "activities: public select"
  on public.activities for select
  using (visibility = 'public');

create policy "activities: owner insert"
  on public.activities for insert
  with check (auth.uid() = user_id);

create policy "activities: owner update"
  on public.activities for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "activities: owner delete"
  on public.activities for delete
  using (auth.uid() = user_id);

revoke all on public.activities from anon, authenticated;
grant select, insert, update, delete on public.activities to authenticated;

-- Extend delete_user_data(target uuid)
create or replace function public.delete_user_data(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.activities where user_id = target;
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

