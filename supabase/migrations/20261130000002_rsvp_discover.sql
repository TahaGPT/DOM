-- F4.2 — RSVP (capacity → waitlist, approval → pending, leave → promote), discovery, counts, public share card.
-- All RSVP changes go through security-definer functions so the rules hold no matter what the client sends.
-- ─────────────────────────────────────────────────────────────────────────────

-- Attendees can see who else is going (outsiders only get counts, via event_stats).
create policy "attendees: co-attendees read"
  on public.event_attendees for select to authenticated
  using (public.is_event_attendee(event_id));

alter table public.event_attendees
  add column if not exists decline_reason text check (decline_reason is null or char_length(decline_reason) <= 200);

create index if not exists event_attendees_waitlist_idx
  on public.event_attendees (event_id, created_at) where status = 'waitlist';

-- Riders never write event_attendees directly (the host still manages via the F4.1 policy + host_decide below).
-- Supabase grants ALL by default; RLS already blocks non-hosts, this keeps it explicit.
-- (no change to grants: the host policy needs insert/update.)

-- Visible to the caller? (host, public/unlisted published rides, or private ones they attend)
create or replace function public.event_visible(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.events e
    where e.id = p_event
      and (e.host_id = (select auth.uid())
           or (e.status <> 'draft' and (e.visibility in ('public', 'unlisted') or public.is_event_attendee(e.id))))
  );
$$;

-- Seats taken = going (+ the host, who joins as lead). Maybe does not hold a seat.
create or replace function public.event_going_count(p_event uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.event_attendees a where a.event_id = p_event and a.status = 'going';
$$;

-- Promote the earliest waitlisted rider while seats are free. Returns the promoted user ids.
create or replace function public.promote_waitlist(p_event uuid)
returns setof uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cap int;
  v_next uuid;
begin
  select capacity into v_cap from public.events where id = p_event;
  loop
    exit when v_cap is not null and public.event_going_count(p_event) >= v_cap;
    select user_id into v_next from public.event_attendees
     where event_id = p_event and status = 'waitlist'
     order by created_at asc
     limit 1
     for update skip locked;
    exit when v_next is null;
    update public.event_attendees set status = 'going', updated_at = now() where event_id = p_event and user_id = v_next;
    return next v_next;
    v_next := null;
  end loop;
end;
$$;

revoke execute on function public.promote_waitlist(uuid) from public, anon, authenticated;

/**
 * The only way a rider changes their own RSVP. p_choice: 'going' | 'maybe' | 'leave'.
 * Returns the resulting status plus anyone promoted off the waitlist (so the app can notify them).
 */
create or replace function public.rsvp(p_event uuid, p_choice text)
returns table (status text, waitlist_position int, promoted uuid[])
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ev public.events%rowtype;
  v_cur text;
  v_new text;
  v_promoted uuid[] := '{}';
begin
  if v_uid is null then
    raise exception 'NOT_SIGNED_IN';
  end if;
  if p_choice not in ('going', 'maybe', 'leave') then
    raise exception 'BAD_CHOICE';
  end if;
  select * into v_ev from public.events where id = p_event for update;
  if not found or not public.event_visible(p_event) then
    raise exception 'EVENT_NOT_FOUND';
  end if;
  if v_ev.host_id = v_uid then
    raise exception 'HOST_CANNOT_RSVP' using hint = 'Hosts are always going. Cancel the ride instead.';
  end if;
  if v_ev.status not in ('published', 'live') then
    raise exception 'EVENT_CLOSED';
  end if;

  select a.status into v_cur from public.event_attendees a where a.event_id = p_event and a.user_id = v_uid;

  if p_choice = 'leave' then
    if v_cur is null then
      return query select 'none'::text, null::int, v_promoted;
      return;
    end if;
    update public.event_attendees set status = 'left', updated_at = now() where event_id = p_event and user_id = v_uid;
    if v_cur = 'going' then
      select coalesce(array_agg(x), '{}') into v_promoted from public.promote_waitlist(p_event) as x;
    end if;
    return query select 'left'::text, null::int, v_promoted;
    return;
  end if;

  -- a declined rider can't re-apply on their own
  if v_cur = 'declined' then
    raise exception 'DECLINED' using hint = 'The host declined your request.';
  end if;

  if p_choice = 'maybe' then
    v_new := case when v_cur in ('pending', 'waitlist') then v_cur else 'maybe' end;
  else -- going
    if v_cur in ('going', 'pending', 'waitlist') then
      v_new := v_cur; -- idempotent: a second tap changes nothing
    elsif v_ev.approval_required then
      v_new := 'pending';
    elsif v_ev.capacity is not null and public.event_going_count(p_event) >= v_ev.capacity then
      v_new := 'waitlist';
    else
      v_new := 'going';
    end if;
  end if;

  insert into public.event_attendees (event_id, user_id, status, role)
  values (p_event, v_uid, v_new, 'rider')
  on conflict (event_id, user_id) do update
    set status = excluded.status,
        -- re-joining the waitlist puts you at the back of the queue
        created_at = case when public.event_attendees.status <> excluded.status and excluded.status = 'waitlist' then now() else public.event_attendees.created_at end,
        updated_at = now();

  -- moving from going to maybe frees a seat
  if v_cur = 'going' and v_new <> 'going' then
    select coalesce(array_agg(x), '{}') into v_promoted from public.promote_waitlist(p_event) as x;
  end if;

  return query
    select v_new,
           case when v_new = 'waitlist' then (
             select count(*)::int from public.event_attendees w
             where w.event_id = p_event and w.status = 'waitlist'
               and w.created_at <= (select a2.created_at from public.event_attendees a2 where a2.event_id = p_event and a2.user_id = v_uid))
           else null end,
           v_promoted;
end;
$$;

revoke execute on function public.rsvp(uuid, text) from public, anon;
grant execute on function public.rsvp(uuid, text) to authenticated;

/** Host approves or declines a pending rider. Approval respects capacity (approved riders past capacity go to the waitlist). */
create or replace function public.host_decide(p_event uuid, p_user uuid, p_approve boolean, p_reason text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ev public.events%rowtype;
  v_new text;
begin
  select * into v_ev from public.events where id = p_event for update;
  if not found or v_ev.host_id <> (select auth.uid()) then
    raise exception 'NOT_HOST';
  end if;
  if not exists (select 1 from public.event_attendees where event_id = p_event and user_id = p_user and status = 'pending') then
    raise exception 'NOT_PENDING';
  end if;
  if not p_approve then
    v_new := 'declined';
  elsif v_ev.capacity is not null and public.event_going_count(p_event) >= v_ev.capacity then
    v_new := 'waitlist';
  else
    v_new := 'going';
  end if;
  update public.event_attendees
     set status = v_new,
         decline_reason = case when p_approve then null else nullif(trim(p_reason), '') end,
         created_at = case when v_new = 'waitlist' then now() else created_at end,
         updated_at = now()
   where event_id = p_event and user_id = p_user;
  return v_new;
end;
$$;

revoke execute on function public.host_decide(uuid, uuid, boolean, text) from public, anon;
grant execute on function public.host_decide(uuid, uuid, boolean, text) to authenticated;

/** Counts anyone who can see the ride may read (outsiders never get the list itself). */
create or replace function public.event_stats(p_event uuid)
returns table (going int, maybe int, waitlist int, pending int, my_status text, my_waitlist_position int, my_decline_reason text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*)::int from public.event_attendees a where a.event_id = p_event and a.status = 'going'),
    (select count(*)::int from public.event_attendees a where a.event_id = p_event and a.status = 'maybe'),
    (select count(*)::int from public.event_attendees a where a.event_id = p_event and a.status = 'waitlist'),
    (select count(*)::int from public.event_attendees a where a.event_id = p_event and a.status = 'pending'),
    (select a.status from public.event_attendees a where a.event_id = p_event and a.user_id = (select auth.uid())),
    (select count(*)::int from public.event_attendees w
      where w.event_id = p_event and w.status = 'waitlist'
        and exists (select 1 from public.event_attendees me where me.event_id = p_event and me.user_id = (select auth.uid()) and me.status = 'waitlist' and w.created_at <= me.created_at)),
    (select a.decline_reason from public.event_attendees a where a.event_id = p_event and a.user_id = (select auth.uid()))
  where public.event_visible(p_event);
$$;

revoke execute on function public.event_stats(uuid) from public, anon;
grant execute on function public.event_stats(uuid) to authenticated;

/**
 * Discover: public, published/live rides starting in [from, to], within radius_km of (lat,lng) when given,
 * optionally filtered by pace / bike class / text. Ordered by start time, then distance.
 */
create or replace function public.discover_events(
  p_lat double precision default null,
  p_lng double precision default null,
  p_radius_km double precision default 100,
  p_from timestamptz default now(),
  p_to timestamptz default now() + interval '60 days',
  p_pace text default null,
  p_bike_classes text[] default null,
  p_query text default null,
  p_limit int default 50
)
returns table (event jsonb, distance_m double precision, going int)
language sql
stable
security definer
set search_path = ''
as $$
  select to_jsonb(e) - 'meet_point',
         case when p_lat is null or p_lng is null then null
              else extensions.st_distance(e.meet_point, extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography) end,
         public.event_going_count(e.id)
  from public.events e
  where e.visibility = 'public'
    and e.status in ('published', 'live')
    and e.starts_at >= p_from - interval '3 hours'   -- rides that started recently are still joinable
    and e.starts_at <= p_to
    and (p_lat is null or p_lng is null or extensions.st_dwithin(e.meet_point, extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography, p_radius_km * 1000))
    and (p_pace is null or e.pace = p_pace)
    and (p_bike_classes is null or e.bike_class = any (p_bike_classes))
    and (p_query is null or trim(p_query) = '' or e.title ilike '%' || trim(p_query) || '%' or e.meet_label ilike '%' || trim(p_query) || '%' or coalesce(e.dest_label, '') ilike '%' || trim(p_query) || '%')
  order by e.starts_at asc, 2 asc nulls last
  limit least(greatest(p_limit, 1), 100);
$$;

revoke execute on function public.discover_events(double precision, double precision, double precision, timestamptz, timestamptz, text, text[], text, int) from public, anon;
grant execute on function public.discover_events(double precision, double precision, double precision, timestamptz, timestamptz, text, text[], text, int) to authenticated;

/** My rides: everything I host or have an active RSVP for, upcoming and past. */
create or replace function public.my_events()
returns table (event jsonb, my_status text, my_role text, going int)
language sql
stable
security definer
set search_path = ''
as $$
  select to_jsonb(e) - 'meet_point', a.status, a.role, public.event_going_count(e.id)
  from public.events e
  join public.event_attendees a on a.event_id = e.id and a.user_id = (select auth.uid())
  where a.status in ('going', 'maybe', 'pending', 'waitlist', 'declined') and e.status <> 'draft'
  order by e.starts_at desc;
$$;

revoke execute on function public.my_events() from public, anon;
grant execute on function public.my_events() to authenticated;

/**
 * Public share card for the web fallback page / WhatsApp preview (callable WITHOUT login by the live page):
 * only public or unlisted, published/live rides, and only the fields a link preview needs.
 */
create or replace function public.event_share_card(p_code text)
returns table (title text, starts_at timestamptz, meet_label text, dest_label text, distance_m int, cover_path text, cover_preset text, status text, share_code text)
language sql
stable
security definer
set search_path = ''
as $$
  select e.title, e.starts_at, e.meet_label, e.dest_label, e.distance_m, e.cover_path, e.cover_preset, e.status, e.share_code
  from public.events e
  where e.share_code = upper(trim(p_code))
    and e.visibility in ('public', 'unlisted')
    and e.status in ('published', 'live', 'ended', 'cancelled');
$$;

revoke execute on function public.event_share_card(text) from public;
grant execute on function public.event_share_card(text) to anon, authenticated;

create index if not exists events_starts_idx on public.events (starts_at) where status in ('published', 'live');
