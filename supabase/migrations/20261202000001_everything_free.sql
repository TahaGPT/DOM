-- Owner decision (2026-12-02): everything in DOM is free for now; subscriptions are future planning.
-- The old "free tier" limits (1 bike, 2 hosted rides, 12 live sharers) were paywall hooks that read a `subscriptions`
-- table that never existed. They become plain abuse guards with generous fixed numbers, and no longer look for a plan.

create or replace function public.check_bike_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit constant int := 10;
  v_count int;
begin
  select count(*) into v_count from public.bikes where user_id = new.user_id and deleted_at is null;
  if v_count >= v_limit then
    raise exception 'BIKE_LIMIT' using hint = format('You can keep up to %s bikes. Remove one to add another.', v_limit);
  end if;
  return new;
end;
$$;

create or replace function public.events_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit constant int := 10;
  v_active int;
begin
  if new.status in ('published', 'live') and (tg_op = 'INSERT' or old.status not in ('published', 'live')) then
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

/** Riders who may share live on one ride at once: the same for every host (no paid plan). */
create or replace function public.convoy_cap(p_host uuid)
returns integer
language sql
immutable
security definer
set search_path = ''
as $$ select 50 $$;
revoke execute on function public.convoy_cap(uuid) from public, anon, authenticated;
