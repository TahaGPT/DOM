-- F4.1 — group ride events: events, event_attendees (minimal; F4.2 adds RSVP rules), event_updates.
-- Visibility: public = discoverable · unlisted = only via its link/code (security-definer RPC) · private = attendees.
-- Drafts are visible to their host only. Host limit: 2 active (published/live) rides on Free (F7.3 raises it).
-- ─────────────────────────────────────────────────────────────────────────────

-- share codes: 6 chars, base32 without look-alikes (no 0/O/1/I/L)
create or replace function public.generate_share_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.events e where e.share_code = code);
  end loop;
  return code;
end;
$$;

create table public.events (
  id                uuid primary key default gen_random_uuid(),
  host_id           uuid not null references auth.users (id) on delete cascade,
  title             text not null check (char_length(title) between 3 and 80),
  description       text check (description is null or char_length(description) <= 1000),
  cover_preset      text check (cover_preset is null or cover_preset ~ '^[a-z0-9_-]{1,32}$'),
  cover_path        text check (cover_path is null or char_length(cover_path) <= 300),
  starts_at         timestamptz not null,
  meet_lat          double precision not null check (meet_lat between -90 and 90),
  meet_lng          double precision not null check (meet_lng between -180 and 180),
  meet_label        text not null check (char_length(meet_label) between 1 and 120),
  meet_point        extensions.geography(Point, 4326)
                      generated always as (extensions.st_setsrid(extensions.st_makepoint(meet_lng, meet_lat), 4326)::extensions.geography) stored,
  dest_lat          double precision check (dest_lat between -90 and 90),
  dest_lng          double precision check (dest_lng between -180 and 180),
  dest_label        text check (dest_label is null or char_length(dest_label) <= 120),
  waypoints         jsonb not null default '[]'::jsonb check (jsonb_typeof(waypoints) = 'array' and jsonb_array_length(waypoints) <= 5),
  route_polyline    text check (route_polyline is null or char_length(route_polyline) <= 200000), -- Valhalla polyline6
  distance_m        integer check (distance_m is null or distance_m >= 0),
  duration_s        integer check (duration_s is null or duration_s >= 0),
  pace              text not null default 'steady' check (pace in ('chill', 'steady', 'spirited')),
  bike_class        text not null default 'any' check (bike_class in ('any', '70cc', '125cc', '150cc', 'big')),
  capacity          integer check (capacity is null or capacity between 2 and 500),
  visibility        text not null default 'public' check (visibility in ('public', 'unlisted', 'private')),
  approval_required boolean not null default false,
  rules             text check (rules is null or char_length(rules) <= 500),
  status            text not null default 'draft' check (status in ('draft', 'published', 'live', 'ended', 'cancelled')),
  cancel_reason     text check (cancel_reason is null or char_length(cancel_reason) <= 300),
  share_code        text not null unique default public.generate_share_code() check (share_code ~ '^[A-Z2-9]{6}$'),
  published_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check ((dest_lat is null) = (dest_lng is null))
);

comment on table public.events is 'Group ride events (F4.1). Public = discoverable, unlisted = link/code only, private = attendees.';

create index events_host_idx on public.events (host_id, starts_at desc);
create index events_public_upcoming_idx on public.events (starts_at) where visibility = 'public' and status in ('published', 'live');
create index events_meet_point_idx on public.events using gist (meet_point);

create trigger events_updated_at
  before update on public.events
  for each row execute procedure public.set_updated_at();

create table public.event_attendees (
  event_id      uuid not null references public.events (id) on delete cascade,
  user_id       uuid not null references auth.users (id) on delete cascade,
  status        text not null default 'going' check (status in ('going', 'maybe', 'waitlist', 'pending', 'declined', 'left')),
  role          text not null default 'rider' check (role in ('rider', 'lead', 'sweep', 'marshal')),
  checked_in_at timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index event_attendees_user_idx on public.event_attendees (user_id);

create trigger event_attendees_updated_at
  before update on public.event_attendees
  for each row execute procedure public.set_updated_at();

create table public.event_updates (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events (id) on delete cascade,
  author_id  uuid references auth.users (id) on delete set null,
  kind       text not null default 'host' check (kind in ('host', 'system')),
  body       text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

create index event_updates_event_idx on public.event_updates (event_id, created_at desc);

-- ── helpers (security definer so RLS policies can call them without recursion) ──
create or replace function public.is_event_host(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.events e where e.id = p_event and e.host_id = (select auth.uid()));
$$;

create or replace function public.is_event_attendee(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.event_attendees a
    where a.event_id = p_event and a.user_id = (select auth.uid()) and a.status in ('going', 'maybe', 'waitlist', 'pending')
  );
$$;

revoke execute on function public.is_event_host(uuid) from public, anon;
revoke execute on function public.is_event_attendee(uuid) from public, anon;
grant execute on function public.is_event_host(uuid) to authenticated;
grant execute on function public.is_event_attendee(uuid) to authenticated;

-- ── RLS ──────────────────────────────────────────────────────────────────────
alter table public.events enable row level security;
alter table public.event_attendees enable row level security;
alter table public.event_updates enable row level security;

create policy "events: host full access"
  on public.events for all to authenticated
  using ((select auth.uid()) = host_id)
  with check ((select auth.uid()) = host_id);

create policy "events: public listed, private to attendees"
  on public.events for select to authenticated
  using (
    status <> 'draft'
    and (visibility = 'public' or (visibility = 'private' and public.is_event_attendee(id)))
  );

create policy "attendees: see own rows"
  on public.event_attendees for select to authenticated
  using ((select auth.uid()) = user_id or public.is_event_host(event_id));

create policy "attendees: host manages"
  on public.event_attendees for all to authenticated
  using (public.is_event_host(event_id))
  with check (public.is_event_host(event_id));

create policy "updates: host writes"
  on public.event_updates for insert to authenticated
  with check (public.is_event_host(event_id) and author_id = (select auth.uid()));

create policy "updates: host and attendees read"
  on public.event_updates for select to authenticated
  using (public.is_event_host(event_id) or public.is_event_attendee(event_id));

revoke all on public.events, public.event_attendees, public.event_updates from anon;
-- Supabase grants ALL to authenticated by default: take UPDATE away, then grant it back per column.
revoke update on public.events from authenticated;
grant select, insert, delete on public.events to authenticated;
-- Hosts may not change who hosts, the share code or the server timestamps: update is granted per column.
grant update (title, description, cover_preset, cover_path, starts_at, meet_lat, meet_lng, meet_label,
              dest_lat, dest_lng, dest_label, waypoints, route_polyline, distance_m, duration_s, pace, bike_class,
              capacity, visibility, approval_required, rules, status, cancel_reason) on public.events to authenticated;
grant select, insert, update, delete on public.event_attendees to authenticated;
grant select, insert on public.event_updates to authenticated;

-- ── unlisted events: readable through their link/code only ──────────────────────
create or replace function public.event_by_code(p_code text)
returns setof public.events
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.events e
  where e.share_code = upper(trim(p_code))
    and e.status <> 'draft'
    and (e.visibility in ('public', 'unlisted')
         or e.host_id = (select auth.uid())
         or (e.visibility = 'private' and public.is_event_attendee(e.id)));
$$;

create or replace function public.event_by_id(p_id uuid)
returns setof public.events
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.events e
  where e.id = p_id
    and (e.host_id = (select auth.uid())
         or (e.status <> 'draft'
             and (e.visibility in ('public', 'unlisted') or (e.visibility = 'private' and public.is_event_attendee(e.id)))));
$$;

revoke execute on function public.event_by_code(text) from public, anon;
revoke execute on function public.event_by_id(uuid) from public, anon;
grant execute on function public.event_by_code(text) to authenticated;
grant execute on function public.event_by_id(uuid) to authenticated;

-- ── publish rules: host limit + published_at ───────────────────────────────────
create or replace function public.events_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit int := 2;  -- Free tier (F7.3 reads subscriptions)
  v_active int;
begin
  if new.status in ('published', 'live') and (tg_op = 'INSERT' or old.status not in ('published', 'live')) then
    begin
      execute 'select coalesce(max(event_limit), 2) from public.subscriptions where user_id = $1' into v_limit using new.host_id;
    exception when undefined_table or undefined_column then
      v_limit := 2;
    end;
    select count(*) into v_active from public.events
     where host_id = new.host_id and status in ('published', 'live') and id <> new.id;
    if v_active >= v_limit then
      raise exception 'HOST_LIMIT_REACHED'
        using hint = format('You can host %s active rides at a time. End or cancel one to publish another.', v_limit);
    end if;
    if new.published_at is null then
      new.published_at := now();
    end if;
  end if;
  if new.status = 'published' and new.starts_at < now() - interval '1 hour' and (tg_op = 'INSERT' or old.status = 'draft') then
    raise exception 'START_IN_PAST' using hint = 'Pick a start time in the future.';
  end if;
  return new;
end;
$$;

create trigger events_before_write
  before insert or update on public.events
  for each row execute procedure public.events_before_write();

-- The host is the first attendee (role lead) once a ride is published, so attendee-only features include them.
create or replace function public.events_after_publish()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('published', 'live') then
    insert into public.event_attendees (event_id, user_id, status, role)
    values (new.id, new.host_id, 'going', 'lead')
    on conflict (event_id, user_id) do nothing;
  end if;
  return new;
end;
$$;

create trigger events_after_publish
  after insert or update of status on public.events
  for each row execute procedure public.events_after_publish();

-- ── cover images ───────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public)
values ('covers', 'covers', true)
on conflict (id) do nothing;

create policy "covers: public read"
  on storage.objects for select
  using (bucket_id = 'covers');
create policy "covers: owner write"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'covers' and (select auth.uid())::text = (storage.foldername(name))[1]);
create policy "covers: owner update"
  on storage.objects for update to authenticated
  using (bucket_id = 'covers' and (select auth.uid())::text = (storage.foldername(name))[1]);
create policy "covers: owner delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'covers' and (select auth.uid())::text = (storage.foldername(name))[1]);

-- ── account deletion: hosted events (cascade to their attendees/updates) and the rider's attendance ──
create or replace function public.delete_user_data(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.event_attendees where user_id = target;
  delete from public.events where host_id = target;
  delete from public.rescue_tag_scans where tag_id in (select id from public.rescue_tags where rider_id = target);
  delete from public.rescue_tags where rider_id = target;
  delete from public.help_request_recipients where request_id in (select id from public.help_requests where rider_id = target);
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
