-- F7.1 — follows, Revs and blocks. Social stays small on purpose (owner decision 2026-12-02): no comments, no chat,
-- no follow requests. A rider's ride visibility (public / followers / private) is the only privacy control.

-- ── tables ──────────────────────────────────────────────────────────────────────────────────────────────────────────
create table public.follows (
  follower_id uuid not null references auth.users (id) on delete cascade,
  followee_id uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  constraint follows_not_self check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows (followee_id, created_at desc);

create table public.blocks (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint blocks_not_self check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);

create table public.revs (
  activity_id uuid not null references public.activities (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (activity_id, user_id)
);
create index revs_activity_idx on public.revs (activity_id);
create index revs_user_idx on public.revs (user_id, created_at desc);

-- ── helpers (security definer so policies and RPCs can read blocks and follows) ──────────────────────────────────────
-- true when the signed-in rider and `p_other` have blocked each other in either direction
create or replace function public.blocked_with(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.blocks b
     where (b.blocker_id = (select auth.uid()) and b.blocked_id = p_other)
        or (b.blocker_id = p_other and b.blocked_id = (select auth.uid()))
  )
$$;

-- may the signed-in rider see this ride? (own rides; public rides; followers-only rides of someone they follow; never across a block)
create or replace function public.can_view_activity(p_activity uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.activities a
     where a.id = p_activity
       and a.deleted_at is null
       and (
         a.user_id = (select auth.uid())
         or (
           not public.blocked_with(a.user_id)
           and (
             a.visibility = 'public'
             or (a.visibility = 'followers' and exists (
                   select 1 from public.follows f where f.follower_id = (select auth.uid()) and f.followee_id = a.user_id))
           )
         )
       )
  )
$$;

revoke execute on function public.blocked_with(uuid), public.can_view_activity(uuid) from public, anon;
grant execute on function public.blocked_with(uuid), public.can_view_activity(uuid) to authenticated;

-- ── rides readable by followers; public rides no longer readable across a block or once deleted ────────────────────────
drop policy "activities: public select" on public.activities;
create policy "activities: public select"
  on public.activities for select to authenticated
  using (visibility = 'public' and deleted_at is null and not public.blocked_with(user_id));

create policy "activities: followers select"
  on public.activities for select to authenticated
  using (
    visibility = 'followers' and deleted_at is null and not public.blocked_with(user_id)
    and exists (select 1 from public.follows f where f.follower_id = (select auth.uid()) and f.followee_id = user_id)
  );

-- ── row-level security ──────────────────────────────────────────────────────────────────────────────────────────────
alter table public.follows enable row level security;
alter table public.blocks  enable row level security;
alter table public.revs    enable row level security;

create policy "follows: see your own" on public.follows for select to authenticated
  using ((select auth.uid()) in (follower_id, followee_id));
create policy "follows: follow someone" on public.follows for insert to authenticated
  with check (follower_id = (select auth.uid()) and not public.blocked_with(followee_id));
create policy "follows: unfollow" on public.follows for delete to authenticated
  using (follower_id = (select auth.uid()));

create policy "blocks: yours" on public.blocks for all to authenticated
  using (blocker_id = (select auth.uid())) with check (blocker_id = (select auth.uid()));

-- Revs are written only through set_rev (it checks you may see the ride and that it is not your own).
create policy "revs: yours, or on your rides" on public.revs for select to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.activities a where a.id = activity_id and a.user_id = (select auth.uid())));

revoke all on public.follows, public.blocks, public.revs from anon, authenticated;
grant select, insert, delete on public.follows to authenticated;
grant select, insert, delete on public.blocks to authenticated;
grant select on public.revs to authenticated;

-- Blocking ends the follow in both directions and removes Revs between the two riders.
create or replace function public.blocks_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.follows
   where (follower_id = new.blocker_id and followee_id = new.blocked_id)
      or (follower_id = new.blocked_id and followee_id = new.blocker_id);
  delete from public.revs r using public.activities a
   where r.activity_id = a.id
     and ((r.user_id = new.blocked_id and a.user_id = new.blocker_id) or (r.user_id = new.blocker_id and a.user_id = new.blocked_id));
  return new;
end;
$$;
create trigger blocks_after_insert after insert on public.blocks for each row execute procedure public.blocks_after_insert();

-- ── Revs ────────────────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.set_rev(p_activity uuid, p_on boolean)
returns table (revved boolean, rev_count integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  owner uuid;
begin
  if me is null then raise exception 'NOT_SIGNED_IN' using errcode = '28000'; end if;
  select a.user_id into owner from public.activities a where a.id = p_activity;
  if owner is null or not public.can_view_activity(p_activity) then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if owner = me then raise exception 'OWN_RIDE' using errcode = 'P0001'; end if;
  if p_on then
    insert into public.revs (activity_id, user_id) values (p_activity, me) on conflict do nothing;
  else
    delete from public.revs where activity_id = p_activity and user_id = me;
  end if;
  return query select exists (select 1 from public.revs where activity_id = p_activity and user_id = me),
                      (select count(*)::int from public.revs where activity_id = p_activity);
end;
$$;

-- ── ride cards: the feed (riders you follow) and a rider's own page ──────────────────────────────────────────────────
-- `route` is the privacy-trimmed path (first and last stretch removed by the activities trigger), simplified for a small drawing.
create or replace function public.ride_cards(
  p_scope text,
  p_user uuid default null,
  p_before timestamptz default null,
  p_before_id uuid default null,
  p_limit integer default 20
)
returns table (
  id uuid, user_id uuid, display_name text, avatar_url text, started_at timestamptz, title text,
  distance_m integer, moving_s integer, avg_kmh numeric, elev_gain_m integer, route jsonb,
  rev_count integer, revved boolean, is_mine boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'NOT_SIGNED_IN' using errcode = '28000'; end if;
  if p_scope not in ('following', 'user') or (p_scope = 'user' and p_user is null) then raise exception 'BAD_SCOPE' using errcode = 'P0001'; end if;
  return query
    select a.id, a.user_id, p.display_name, p.avatar_url, a.started_at, a.title,
           a.distance_m, a.moving_s, a.avg_kmh, a.elev_gain_m,
           case when a.path is null then null
                else (extensions.st_asgeojson(extensions.st_simplifypreservetopology(a.path::extensions.geometry, 0.0003)))::jsonb -> 'coordinates' end,
           (select count(*)::int from public.revs r where r.activity_id = a.id),
           exists (select 1 from public.revs r where r.activity_id = a.id and r.user_id = me),
           a.user_id = me
      from public.activities a
      join public.profiles p on p.id = a.user_id
     where a.deleted_at is null
       and a.simulated = false
       and (
         (p_scope = 'following' and exists (select 1 from public.follows f where f.follower_id = me and f.followee_id = a.user_id))
         or (p_scope = 'user' and a.user_id = p_user)
       )
       and (a.user_id = me or (
             not public.blocked_with(a.user_id)
             and (a.visibility = 'public'
                  or (a.visibility = 'followers' and exists (select 1 from public.follows f where f.follower_id = me and f.followee_id = a.user_id)))))
       and (p_before is null or (a.started_at, a.id) < (p_before, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
     order by a.started_at desc, a.id desc
     limit greatest(1, least(coalesce(p_limit, 20), 50));
end;
$$;

-- ── a rider's page ──────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.rider_profile(p_user uuid)
returns table (
  id uuid, display_name text, avatar_url text, city text,
  ride_count integer, lifetime_km numeric, follower_count integer, following_count integer,
  i_follow boolean, follows_me boolean, blocked_by_me boolean, is_me boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'NOT_SIGNED_IN' using errcode = '28000'; end if;
  -- someone who blocked you looks like someone who does not exist
  if exists (select 1 from public.blocks b where b.blocker_id = p_user and b.blocked_id = me) then return; end if;
  return query
    select p.id, p.display_name, p.avatar_url, p.city,
           (select count(*)::int from public.activities a
             where a.user_id = p.id and a.deleted_at is null and a.simulated = false and public.can_view_activity(a.id)),
           (select coalesce(round(sum(a.distance_m) / 1000.0, 1), 0) from public.activities a
             where a.user_id = p.id and a.deleted_at is null and a.simulated = false and public.can_view_activity(a.id)),
           (select count(*)::int from public.follows f where f.followee_id = p.id),
           (select count(*)::int from public.follows f where f.follower_id = p.id),
           exists (select 1 from public.follows f where f.follower_id = me and f.followee_id = p.id),
           exists (select 1 from public.follows f where f.follower_id = p.id and f.followee_id = me),
           exists (select 1 from public.blocks b where b.blocker_id = me and b.blocked_id = p.id),
           p.id = me
      from public.profiles p
     where p.id = p_user and p.onboarded_at is not null;
end;
$$;

-- ── finding riders ──────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.find_riders(p_query text)
returns table (id uuid, display_name text, avatar_url text, city text, i_follow boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  q text := trim(coalesce(p_query, ''));
begin
  if me is null then raise exception 'NOT_SIGNED_IN' using errcode = '28000'; end if;
  if char_length(q) < 2 then return; end if;
  q := replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_');
  return query
    select p.id, p.display_name, p.avatar_url, p.city,
           exists (select 1 from public.follows f where f.follower_id = me and f.followee_id = p.id)
      from public.profiles p
     where p.id <> me and p.onboarded_at is not null and p.display_name ilike '%' || q || '%'
       and not exists (select 1 from public.blocks b where (b.blocker_id = me and b.blocked_id = p.id) or (b.blocker_id = p.id and b.blocked_id = me))
     order by (p.display_name ilike q || '%') desc, p.display_name
     limit 20;
end;
$$;

-- riders you have been on group rides with (both "going"), not yet followed
create or replace function public.suggested_riders()
returns table (id uuid, display_name text, avatar_url text, city text, shared_rides integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'NOT_SIGNED_IN' using errcode = '28000'; end if;
  return query
    select p.id, p.display_name, p.avatar_url, p.city, count(*)::int
      from public.event_attendees mine
      join public.event_attendees other on other.event_id = mine.event_id and other.user_id <> me
      join public.profiles p on p.id = other.user_id
     where mine.user_id = me and mine.status = 'going' and other.status = 'going' and p.onboarded_at is not null
       and not exists (select 1 from public.follows f where f.follower_id = me and f.followee_id = p.id)
       and not exists (select 1 from public.blocks b where (b.blocker_id = me and b.blocked_id = p.id) or (b.blocker_id = p.id and b.blocked_id = me))
     group by p.id, p.display_name, p.avatar_url, p.city
     order by count(*) desc, p.display_name
     limit 10;
end;
$$;

-- ── what happened on your side: new followers, and Revs on your rides (batched per ride) ───────────────────────────────
create or replace function public.social_activity(p_since timestamptz default null)
returns table (kind text, at timestamptz, user_id uuid, display_name text, avatar_url text, activity_id uuid, title text, others integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  since timestamptz := coalesce(p_since, now() - interval '30 days');
begin
  if me is null then raise exception 'NOT_SIGNED_IN' using errcode = '28000'; end if;
  return query
    (select 'follower'::text, f.created_at, f.follower_id, p.display_name, p.avatar_url, null::uuid, null::text, 0
       from public.follows f join public.profiles p on p.id = f.follower_id
      where f.followee_id = me and f.created_at >= since and not public.blocked_with(f.follower_id)
      order by f.created_at desc limit 20)
    union all
    (select 'revs'::text, latest.at, latest.user_id, p.display_name, p.avatar_url, a.id, a.title, latest.n - 1
       from public.activities a
       join lateral (
         select max(r.created_at) as at, count(*)::int as n,
                (array_agg(r.user_id order by r.created_at desc))[1] as user_id
           from public.revs r
          where r.activity_id = a.id and r.created_at >= since and not public.blocked_with(r.user_id)
       ) latest on latest.n > 0
       join public.profiles p on p.id = latest.user_id
      where a.user_id = me and a.deleted_at is null
      order by latest.at desc limit 20)
    order by 2 desc;
end;
$$;

revoke execute on function
  public.set_rev(uuid, boolean), public.ride_cards(text, uuid, timestamptz, uuid, integer), public.rider_profile(uuid),
  public.find_riders(text), public.suggested_riders(), public.social_activity(timestamptz)
  from public, anon;
grant execute on function
  public.set_rev(uuid, boolean), public.ride_cards(text, uuid, timestamptz, uuid, integer), public.rider_profile(uuid),
  public.find_riders(text), public.suggested_riders(), public.social_activity(timestamptz)
  to authenticated;
