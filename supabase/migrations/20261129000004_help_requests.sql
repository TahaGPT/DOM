-- F3.6: help_requests, help_request_recipients, RLS, delete_user_data() update
-- ---------------------------------------------------------------------------

-- 1. help_requests table
create table public.help_requests (
  id          uuid primary key default gen_random_uuid(),
  rider_id    uuid not null references auth.users (id) on delete cascade,
  problem     text not null check (problem in ('puncture','fuel','wont_start','battery','lost','other')),
  note        text check (note is null or char_length(note) <= 80),
  lat         double precision,
  lng         double precision,
  status      text not null default 'active'
                check (status in ('active','sorted','moving','cancelled')),
  created_at  timestamptz not null default now(),
  closed_at   timestamptz
);

comment on table public.help_requests is 'Help Circle requests (F3.6). Private: rider-only RLS.';

create index help_requests_rider_idx on public.help_requests (rider_id, created_at desc)
  where status = 'active';

-- 2. help_request_recipients table
create table public.help_request_recipients (
  id           uuid primary key default gen_random_uuid(),
  request_id   uuid not null references public.help_requests (id) on delete cascade,
  contact_id   uuid references public.emergency_contacts (id) on delete set null,
  name         text not null,
  phone_e164   text,
  channel      text not null check (channel in ('push','sms','composer')),
  status       text not null default 'sending'
                 check (status in ('sending','sent','delivered','seen','replied','failed')),
  reply        text check (reply is null or reply in ('on_my_way','call_me','cant_come')),
  seen_at      timestamptz,
  replied_at   timestamptz,
  updated_at   timestamptz not null default now(),
  created_at   timestamptz not null default now()
);

comment on table public.help_request_recipients is 'Per-contact delivery & reply status (F3.6). Monotonic status ladder.';

create index help_request_recipients_request_idx
  on public.help_request_recipients (request_id);

create trigger help_request_recipients_updated_at
  before update on public.help_request_recipients
  for each row execute procedure public.set_updated_at();

-- 3. RLS: help_requests — rider owns their rows
alter table public.help_requests enable row level security;

create policy "help_requests: rider select"
  on public.help_requests for select
  using (auth.uid() = rider_id);

create policy "help_requests: rider insert"
  on public.help_requests for insert
  with check (auth.uid() = rider_id);

create policy "help_requests: rider update"
  on public.help_requests for update
  using (auth.uid() = rider_id)
  with check (auth.uid() = rider_id);

revoke all on public.help_requests from anon, authenticated;
grant select, insert, update on public.help_requests to authenticated;

-- 4. RLS: help_request_recipients — rider owns their rows via request
alter table public.help_request_recipients enable row level security;

create policy "help_request_recipients: rider select"
  on public.help_request_recipients for select
  using (
    exists (
      select 1 from public.help_requests hr
      where hr.id = help_request_recipients.request_id
        and hr.rider_id = auth.uid()
    )
  );

create policy "help_request_recipients: rider insert"
  on public.help_request_recipients for insert
  with check (
    exists (
      select 1 from public.help_requests hr
      where hr.id = help_request_recipients.request_id
        and hr.rider_id = auth.uid()
    )
  );

create policy "help_request_recipients: rider update"
  on public.help_request_recipients for update
  using (
    exists (
      select 1 from public.help_requests hr
      where hr.id = help_request_recipients.request_id
        and hr.rider_id = auth.uid()
    )
  );

revoke all on public.help_request_recipients from anon, authenticated;
grant select, insert, update on public.help_request_recipients to authenticated;

-- 5. Extend delete_user_data() to include help tables
create or replace function public.delete_user_data(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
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

