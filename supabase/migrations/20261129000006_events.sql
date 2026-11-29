-- F4.1: events, event_attendees, event_updates, host-limit trigger, RLS, covers bucket, delete_user_data()
-- ---------------------------------------------------------------------------

-- 1. events table
create table public.events (
  id                 uuid primary key default gen_random_uuid(),
  host_id            uuid not null references auth.users (id) on delete cascade,
  title              text not null check (char_length(title) >= 1 and char_length(title) <= 120),
  starts_at          timestamptz not null,
  cover_preset       text check (cover_preset is null or cover_preset in ('sunset', 'midnight', 'canyon', 'city')),
  cover_path         text,
  meet_lat           double precision,
  meet_lng           double precision,
  meet_name          text,
  dest_lat           double precision,
  dest_lng           double precision,
  dest_name          text,
  waypoints          jsonb not null default '[]'::jsonb,
  route              extensions.geography(LineString, 4326),
  route_polyline     text,
  distance_m         integer check (distance_m is null or distance_m >= 0),
  duration_s         integer check (duration_s is null or duration_s >= 0),
  pace               text not null default 'steady' check (pace in ('chill', 'steady', 'spirited')),
  bike_class         text not null default 'any' check (bike_class in ('any', '70cc', '125cc', '150cc', 'big')),
  capacity           integer check (capacity is null or capacity >= 2),
  visibility         text not null default 'public' check (visibility in ('public', 'unlisted', 'private')),
  requires_approval  boolean not null default false,
  rules              text check (rules is null or char_length(rules) <= 500),
  share_code         text not null unique check (char_length(share_code) >= 6 and char_length(share_code) <= 12),
  status             text not null default 'draft' check (status in ('draft', 'published', 'active', 'ended', 'cancelled')),
  cancel_reason      text check (cancel_reason is null or char_length(cancel_reason) <= 300),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

comment on table public.events is 'Group ride events (F4.1).';

create index events_host_idx on public.events (host_id, starts_at desc);
create index events_public_idx on public.events (starts_at asc)
  where visibility = 'public' and status in ('published', 'active');

create trigger events_updated_at
  before update on public.events
  for each row execute procedure public.set_updated_at();

-- 2. event_attendees table (used by private RLS & push-fanout; extended in F4.2)
create table public.event_attendees (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  status      text not null default 'going' check (status in ('going', 'maybe', 'pending', 'declined')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (event_id, user_id)
);

comment on table public.event_attendees is 'Event attendees & RSVP status (F4.1/F4.2).';

create index event_attendees_event_idx on public.event_attendees (event_id, status);
create index event_attendees_user_idx on public.event_attendees (user_id);

create trigger event_attendees_updated_at
  before update on public.event_attendees
  for each row execute procedure public.set_updated_at();

-- 3. event_updates table
create table public.event_updates (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events (id) on delete cascade,
  author_id   uuid not null references auth.users (id) on delete cascade,
  kind        text not null default 'host' check (kind in ('host', 'system')),
  body        text not null check (char_length(body) >= 1 and char_length(body) <= 500),
  created_at  timestamptz not null default now()
);

comment on table public.event_updates is 'Host & system updates for group ride events (F4.1).';

create index event_updates_event_idx on public.event_updates (event_id, created_at desc);

-- 4. Host limit trigger: Free = 2 active hosted rides; Pro/Crew read from subscriptions if present
create or replace function public.check_event_host_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit  int := 2;
  v_count  int;
begin
  if new.status not in ('published', 'active') then
    return new;
  end if;

  -- Skip if updating an already published/active event
  if tg_op = 'UPDATE' and old.status in ('published', 'active') then
    return new;
  end if;

  begin
    select max(event_host_limit) into v_limit
    from public.subscriptions
    where user_id = new.host_id;
    if v_limit is null then
      v_limit := 2;
    end if;
  exception when undefined_table then
    v_limit := 2;
  end;

  -- Negative or 0 limit means unlimited (Crew)
  if v_limit < 0 then
    return new;
  end if;

  select count(*) into v_count
  from public.events
  where host_id = new.host_id
    and id <> new.id
    and status in ('published', 'active');

  if v_count >= v_limit then
    raise exception 'HOST_LIMIT_EVENTS' using
      hint = format('Free tier allows %s active hosted rides.', v_limit);
  end if;

  return new;
end;
$$;

create trigger enforce_event_host_limit
  before insert or update of status on public.events
  for each row execute procedure public.check_event_host_limit();

-- 5. Helper to avoid RLS recursion between events <-> event_attendees
create or replace function public.is_event_attendee(p_event_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.event_attendees ea
    where ea.event_id = p_event_id
      and ea.user_id = p_user_id
      and ea.status in ('going', 'maybe', 'pending')
  );
$$;

revoke all on function public.is_event_attendee(uuid, uuid) from public;
grant execute on function public.is_event_attendee(uuid, uuid) to authenticated;

-- RLS: events
alter table public.events enable row level security;

create policy "events: host full select"
  on public.events for select
  using (auth.uid() = host_id);

create policy "events: public select"
  on public.events for select
  using (
    visibility = 'public'
    and status in ('published', 'active', 'ended', 'cancelled')
  );

create policy "events: private attendee select"
  on public.events for select
  using (
    visibility = 'private'
    and status in ('published', 'active', 'ended', 'cancelled')
    and public.is_event_attendee(events.id, auth.uid())
  );

create policy "events: host insert"
  on public.events for insert
  with check (auth.uid() = host_id);

create policy "events: host update"
  on public.events for update
  using (auth.uid() = host_id)
  with check (auth.uid() = host_id);

create policy "events: host delete"
  on public.events for delete
  using (auth.uid() = host_id);

revoke all on public.events from anon, authenticated;
grant select, insert, update, delete on public.events to authenticated;

-- Security-definer RPC to fetch an unlisted (or public) event by share_code
create or replace function public.get_event_by_share_code(p_code text)
returns setof public.events
language sql
security definer
set search_path = ''
as $$
  select e.*
  from public.events e
  where e.share_code = upper(trim(p_code))
    and e.status in ('published', 'active', 'ended', 'cancelled')
    and e.visibility in ('public', 'unlisted')
  limit 1;
$$;

revoke all on function public.get_event_by_share_code(text) from public;
grant execute on function public.get_event_by_share_code(text) to anon, authenticated;

-- 6. RLS: event_attendees
alter table public.event_attendees enable row level security;

create policy "event_attendees: host or self select"
  on public.event_attendees for select
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.events e
      where e.id = event_attendees.event_id and e.host_id = auth.uid()
    )
  );

-- RSVP/self-join policies are added with F4.2; until then, client inserts are denied.

create policy "event_attendees: host or self update"
  on public.event_attendees for update
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.events e
      where e.id = event_attendees.event_id and e.host_id = auth.uid()
    )
  );

revoke all on public.event_attendees from anon, authenticated;
grant select, insert, update on public.event_attendees to authenticated;

-- 7. RLS: event_updates
alter table public.event_updates enable row level security;

create policy "event_updates: readable with event"
  on public.event_updates for select
  using (
    exists (
      select 1 from public.events e
      where e.id = event_updates.event_id
        and (
          e.host_id = auth.uid()
          or (e.visibility = 'public' and e.status in ('published', 'active', 'ended', 'cancelled'))
          or (e.visibility = 'private' and exists (
            select 1 from public.event_attendees ea
            where ea.event_id = e.id and ea.user_id = auth.uid()
          ))
        )
    )
  );

create policy "event_updates: host insert"
  on public.event_updates for insert
  with check (
    auth.uid() = author_id
    and exists (
      select 1 from public.events e
      where e.id = event_updates.event_id and e.host_id = auth.uid()
    )
  );

revoke all on public.event_updates from anon, authenticated;
grant select, insert on public.event_updates to authenticated;

-- 8. Storage bucket: covers (public read, owner write)
insert into storage.buckets (id, name, public)
values ('covers', 'covers', true)
on conflict (id) do nothing;

create policy "covers: public read"
  on storage.objects for select
  using (bucket_id = 'covers');

create policy "covers: owner write"
  on storage.objects for insert
  with check (bucket_id = 'covers' and auth.uid()::text = (storage.foldername(name))[1]);

-- 9. Extend delete_user_data() with events tables
create or replace function public.delete_user_data(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.event_updates where author_id = target;
  delete from public.event_attendees where user_id = target;
  delete from public.events where host_id = target;
  delete from public.rescue_tag_scans rts
    using public.rescue_tags rt
    where rts.tag_id = rt.id and rt.rider_id = target;
  delete from public.rescue_tags where rider_id = target;
  delete from public.help_request_recipients hrr
    using public.help_requests hr
    where hrr.request_id = hr.id and hr.rider_id = target;
  delete from public.help_requests where rider_id = target;
  delete from public.live_tracks where user_id = target;
  delete from public.incident_actions where user_id = target;
  delete from public.incidents where user_id = target;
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
