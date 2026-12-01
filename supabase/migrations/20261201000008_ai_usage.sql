-- F6.4 — how many assistant conversations a rider has started this month (the free tier allows 5).
-- The conversations themselves are NOT stored on the server: they live on the rider's phone.
create table public.ai_chat_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  chats int not null default 0 check (chats >= 0),
  primary key (user_id, month)
);
alter table public.ai_chat_usage enable row level security;
-- a rider may read their own count (to show "3 of 5 used"); nobody can write it from the app
create policy ai_usage_own_read on public.ai_chat_usage for select to authenticated using (user_id = auth.uid());

-- counts one more conversation if the limit allows it, atomically. Only the Edge Function (service role) can call it.
create or replace function public.ai_consume_chat(p_user uuid, p_month text, p_limit int)
returns table (allowed boolean, used int)
language plpgsql security definer set search_path = ''
as $$
declare n int;
begin
  insert into public.ai_chat_usage (user_id, month, chats) values (p_user, p_month, 0) on conflict do nothing;
  update public.ai_chat_usage set chats = chats + 1 where user_id = p_user and month = p_month and chats < p_limit returning chats into n;
  if n is null then
    return query select false, (select chats from public.ai_chat_usage where user_id = p_user and month = p_month);
  else
    return query select true, n;
  end if;
end $$;
revoke execute on function public.ai_consume_chat(uuid, text, int) from public, anon, authenticated;
grant execute on function public.ai_consume_chat(uuid, text, int) to service_role;

create or replace function public.delete_user_data(target uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.ai_chat_usage where user_id = target;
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
