-- F4.4 — Live convoy sharing. Positions travel over a PRIVATE Realtime broadcast channel `ride:<event>:<epoch>` and
-- are never stored: no table here has a position column. What is stored is only who is sharing, since when, until when.
-- Realtime checks permission only when a phone JOINS a channel, so a rider who is removed could keep listening on an
-- open one. The epoch fixes that: it goes up when a rider leaves or is removed, everyone else moves to the new
-- channel, and nobody sends on the old one again.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.events add column if not exists convoy_epoch integer not null default 1;

create table public.convoy_sessions (
  event_id           uuid not null references public.events (id) on delete cascade,
  user_id            uuid not null references auth.users (id) on delete cascade,
  sharing_started_at timestamptz not null default now(),
  expires_at         timestamptz not null,
  stopped_at         timestamptz,
  stop_reason        text check (stop_reason is null or stop_reason in ('user', 'expired', 'ride_ended', 'left')),
  primary key (event_id, user_id)
);

comment on table public.convoy_sessions is 'Who is sharing live position on a ride (F4.4). Holds NO positions.';

create index convoy_sessions_active_idx on public.convoy_sessions (expires_at) where stopped_at is null;

alter table public.convoy_sessions enable row level security;
-- riders on the ride may see who is sharing; all writes go through the functions below
create policy "convoy: riders see who is sharing"
  on public.convoy_sessions for select to authenticated
  using (public.is_event_host(event_id) or public.is_event_attendee(event_id));
revoke all on public.convoy_sessions from anon, authenticated;
grant select on public.convoy_sessions to authenticated;

/** Sharers allowed at once: 12 free (safety is never paywalled below that); the host's Crew plan raises it (F7.3). */
create or replace function public.convoy_cap(p_host uuid)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cap int := 12;
begin
  begin
    execute 'select coalesce(max(convoy_limit), 12) from public.subscriptions where user_id = $1' into v_cap using p_host;
  exception when undefined_table or undefined_column then
    v_cap := 12;
  end;
  return v_cap;
end;
$$;
revoke execute on function public.convoy_cap(uuid) from public, anon, authenticated;

/** Opt in. Only a checked-in rider on a live ride. Restarting after Stop reuses the row. */
create or replace function public.start_convoy_session(p_event uuid)
returns table (started_at timestamptz, expires_at timestamptz, sharers int)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_ev public.events%rowtype;
  v_cap int;
  v_others int;
begin
  if v_uid is null then raise exception 'NOT_SIGNED_IN'; end if;
  -- lock the ride so two riders cannot both take the last free place
  select * into v_ev from public.events e where e.id = p_event for update;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;
  if v_ev.status <> 'live' then raise exception 'RIDE_NOT_LIVE'; end if;
  if not exists (select 1 from public.event_attendees a
                  where a.event_id = p_event and a.user_id = v_uid and a.status in ('going', 'maybe') and a.checked_in_at is not null) then
    raise exception 'NOT_CHECKED_IN';
  end if;
  v_cap := public.convoy_cap(v_ev.host_id);
  select count(*) into v_others from public.convoy_sessions s
   where s.event_id = p_event and s.user_id <> v_uid and s.stopped_at is null and s.expires_at > now();
  if v_others >= v_cap then
    raise exception 'CONVOY_FULL' using hint = format('Live sharing holds %s riders on this ride.', v_cap);
  end if;

  insert into public.convoy_sessions as s (event_id, user_id, sharing_started_at, expires_at)
  values (p_event, v_uid, now(), now() + interval '12 hours')
  on conflict (event_id, user_id) do update
    set sharing_started_at = case when s.stopped_at is null and s.expires_at > now() then s.sharing_started_at else now() end,
        expires_at         = case when s.stopped_at is null and s.expires_at > now() then s.expires_at else now() + interval '12 hours' end,
        stopped_at = null,
        stop_reason = null;

  return query
    select s.sharing_started_at, s.expires_at, v_others + 1
    from public.convoy_sessions s where s.event_id = p_event and s.user_id = v_uid;
end;
$$;
revoke execute on function public.start_convoy_session(uuid) from public, anon;
grant execute on function public.start_convoy_session(uuid) to authenticated;

create or replace function public.stop_convoy_session(p_event uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.convoy_sessions set stopped_at = now(), stop_reason = 'user'
   where event_id = p_event and user_id = (select auth.uid()) and stopped_at is null;
$$;
revoke execute on function public.stop_convoy_session(uuid) from public, anon;
grant execute on function public.stop_convoy_session(uuid) to authenticated;

/**
 * What a phone polls while sharing: is MY session still on, which channel to use now, and who is sharing (so
 * messages from anyone else are ignored and stopped riders disappear).
 */
create or replace function public.convoy_status(p_event uuid)
returns table (active boolean, stop_reason text, topic text, started_at timestamptz, expires_at timestamptz, sharers uuid[])
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(mine.stopped_at is null and mine.expires_at > now() and e.status = 'live', false),
    mine.stop_reason,
    case when mine.stopped_at is null and mine.expires_at > now() and e.status = 'live' then 'ride:' || e.id::text || ':' || e.convoy_epoch::text end,
    mine.sharing_started_at,
    mine.expires_at,
    array(select s.user_id from public.convoy_sessions s where s.event_id = e.id and s.stopped_at is null and s.expires_at > now() order by s.sharing_started_at)
  from public.events e
  left join public.convoy_sessions mine on mine.event_id = e.id and mine.user_id = (select auth.uid())
  where e.id = p_event and (public.is_event_host(p_event) or public.is_event_attendee(p_event) or mine.user_id is not null);
$$;
revoke execute on function public.convoy_status(uuid) from public, anon;
grant execute on function public.convoy_status(uuid) to authenticated;

/** Tells connected phones a session ended (carries ids and a reason only, never a position). */
create or replace function public.announce_session_end(p_event uuid, p_user uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(jsonb_build_object('userId', p_user, 'reason', p_reason), 'session_ended',
                        'ride:' || p_event::text || ':' || (select convoy_epoch from public.events where id = p_event)::text, true);
exception when others then
  null; -- phones also re-check their session every few seconds
end;
$$;
revoke execute on function public.announce_session_end(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.end_convoy_sessions(p_event uuid, p_user uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in
    update public.convoy_sessions s set stopped_at = now(), stop_reason = p_reason
     where s.event_id = p_event and (p_user is null or s.user_id = p_user) and s.stopped_at is null
    returning s.user_id
  loop
    perform public.announce_session_end(p_event, r.user_id, p_reason);
  end loop;
end;
$$;
revoke execute on function public.end_convoy_sessions(uuid, uuid, text) from public, anon, authenticated;

-- the ride ends or is cancelled → every session ends at once
create or replace function public.events_end_convoy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('ended', 'cancelled') and old.status is distinct from new.status then
    perform public.end_convoy_sessions(new.id, null, 'ride_ended');
  end if;
  return new;
end;
$$;
create trigger events_end_convoy
  after update of status on public.events
  for each row execute procedure public.events_end_convoy();

-- a rider leaves or is removed → their sharing ends at once
create or replace function public.attendee_end_convoy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status not in ('going', 'maybe') and old.status is distinct from new.status then
    perform public.end_convoy_sessions(new.event_id, new.user_id, 'left');
    -- anyone who ever shared may still hold the channel open (even after Stop): move the convoy to a new one
    if exists (select 1 from public.convoy_sessions s where s.event_id = new.event_id and s.user_id = new.user_id) then
      update public.events set convoy_epoch = convoy_epoch + 1 where id = new.event_id;
    end if;
  end if;
  return new;
end;
$$;
create trigger attendee_end_convoy
  after update of status on public.event_attendees
  for each row execute procedure public.attendee_end_convoy();

/** 12-hour limit. Run every minute by pg_cron. */
create or replace function public.expire_convoy_sessions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  n int := 0;
begin
  for r in
    update public.convoy_sessions s set stopped_at = now(), stop_reason = 'expired'
     where s.stopped_at is null and s.expires_at <= now()
    returning s.event_id, s.user_id
  loop
    perform public.announce_session_end(r.event_id, r.user_id, 'expired');
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.expire_convoy_sessions() from public, anon, authenticated;

select cron.schedule('expire-convoy-sessions', '* * * * *', $$select public.expire_convoy_sessions();$$);

-- ── Realtime authorisation for topic ride:<event>:<epoch> ──────────────────────────────
-- Only a checked-in rider with an active session on a live ride may receive or send on the channel.
create or replace function public.is_convoy_member(p_topic text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_event uuid;
  v_epoch int;
begin
  if p_topic is null or p_topic !~ '^ride:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[0-9]{1,9}$' then
    return false;
  end if;
  v_event := split_part(p_topic, ':', 2)::uuid;
  v_epoch := split_part(p_topic, ':', 3)::int;
  return exists (
    select 1
    from public.convoy_sessions s
    join public.event_attendees a on a.event_id = s.event_id and a.user_id = s.user_id
    join public.events e on e.id = s.event_id
    where s.event_id = v_event and s.user_id = (select auth.uid())
      and s.stopped_at is null and s.expires_at > now()
      and a.status in ('going', 'maybe') and a.checked_in_at is not null
      and e.status = 'live' and e.convoy_epoch = v_epoch
  );
end;
$$;
revoke execute on function public.is_convoy_member(text) from public, anon;
grant execute on function public.is_convoy_member(text) to authenticated;

create policy "convoy channel: members receive"
  on realtime.messages for select to authenticated
  using (realtime.messages.extension in ('broadcast', 'presence') and public.is_convoy_member((select realtime.topic())));

create policy "convoy channel: members send"
  on realtime.messages for insert to authenticated
  with check (realtime.messages.extension in ('broadcast', 'presence') and public.is_convoy_member((select realtime.topic())));

-- ── account deletion ──
create or replace function public.delete_user_data(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.convoy_sessions where user_id = target;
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
