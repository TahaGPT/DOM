-- F6.3 — service history, reminder intervals, fuel log; the odometer follows recorded rides.
create table public.maintenance_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  bike_id uuid not null references public.bikes (id) on delete cascade,
  type text not null check (type in ('oil', 'oilFilter', 'airFilter', 'chain', 'brakes', 'tyres', 'battery', 'service', 'other')),
  done_on date not null,
  odometer_km numeric(9, 1) not null check (odometer_km >= 0),
  cost_pkr int check (cost_pkr is null or cost_pkr between 0 and 10000000),
  workshop text check (workshop is null or char_length(workshop) <= 80),
  note text check (note is null or char_length(note) <= 200),
  created_at timestamptz not null default now()
);
create index maintenance_records_bike_idx on public.maintenance_records (bike_id, type, done_on desc);

create table public.maintenance_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  bike_id uuid not null references public.bikes (id) on delete cascade,
  type text not null check (type in ('oil', 'oilFilter', 'airFilter', 'chain', 'brakes', 'tyres', 'battery', 'service', 'other')),
  interval_km int check (interval_km is null or interval_km between 1 and 200000),
  interval_days int check (interval_days is null or interval_days between 1 and 3650),
  -- where counting starts when nothing has been logged yet: the odometer and day the reminder was set up
  base_km numeric(9, 1) not null default 0,
  base_date date not null default current_date,
  created_at timestamptz not null default now(),
  unique (bike_id, type),
  check (interval_km is not null or interval_days is not null)
);

create table public.fuel_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  bike_id uuid not null references public.bikes (id) on delete cascade,
  filled_on date not null,
  litres numeric(6, 2) not null check (litres > 0 and litres <= 100),
  cost_pkr int check (cost_pkr is null or cost_pkr between 0 and 1000000),
  odometer_km numeric(9, 1) not null check (odometer_km >= 0),
  full_tank boolean not null default true,
  created_at timestamptz not null default now()
);
create index fuel_logs_bike_idx on public.fuel_logs (bike_id, odometer_km);

do $$
declare t text;
begin
  foreach t in array array['maintenance_records', 'maintenance_reminders', 'fuel_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = auth.uid())', t || '_select', t);
    -- a rider can only write rows for their own bike, as themselves
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = auth.uid() and exists (select 1 from public.bikes b where b.id = bike_id and b.user_id = auth.uid()))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = auth.uid())', t || '_delete', t);
  end loop;
end $$;

-- the odometer advances when a recorded (not simulated) ride is saved against a bike. A manual correction in the garage simply overwrites it.
create or replace function public.advance_odometer() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.bike_id is not null and not new.simulated and new.distance_m > 0 then
    update public.bikes set odometer_km = round(odometer_km + new.distance_m / 1000.0, 1) where id = new.bike_id and user_id = new.user_id;
  end if;
  return new;
end $$;
create trigger activities_advance_odometer after insert on public.activities for each row execute function public.advance_odometer();
revoke execute on function public.advance_odometer() from public, anon, authenticated;

create or replace function public.delete_user_data(target uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.fuel_logs where user_id = target;
  delete from public.maintenance_records where user_id = target;
  delete from public.maintenance_reminders where user_id = target;
  delete from public.community_spot_reports where user_id = target;
  delete from public.place_checkins where user_id = target;
  update public.pois set created_by = null where created_by = target;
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
