-- F6.3 — the bike odometer follows recorded rides.
-- Service history, reminder intervals and the fuel log live ON THE PHONE (they are personal records, like the papers wallet),
-- so there are no tables for them here.
create or replace function public.advance_odometer() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.bike_id is not null and not new.simulated and new.distance_m > 0 then
    update public.bikes set odometer_km = round(odometer_km + new.distance_m / 1000.0, 1) where id = new.bike_id and user_id = new.user_id;
  end if;
  return new;
end $$;
drop trigger if exists activities_advance_odometer on public.activities;
create trigger activities_advance_odometer after insert on public.activities for each row execute function public.advance_odometer();
revoke execute on function public.advance_odometer() from public, anon, authenticated;
