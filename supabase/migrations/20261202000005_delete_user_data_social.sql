-- Delete account must remove EVERYTHING private about a rider (repo rule). This adds what later features stored:
-- follows and blocks (both directions), Revs, family beacons (F7.1, F7.7) and the assistant's monthly chat counter (F6.4).
create or replace function public.delete_user_data(target uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.follows where follower_id = target or followee_id = target;
  delete from public.blocks where blocker_id = target or blocked_id = target;
  delete from public.revs where user_id = target;
  delete from public.beacons where user_id = target;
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
