-- F7.7 follow-up (owner decision 2026-12-02): the family is told on WhatsApp, from the rider's own phone, so the server never
-- needs anyone's phone number. Recipients become names only; numbers that were stored are removed; the SMS bookkeeping goes.

update public.beacons b set recipients =
  (select coalesce(jsonb_agg(jsonb_build_object('name', r ->> 'name')), '[]'::jsonb) from jsonb_array_elements(b.recipients) r);
alter table public.beacons drop column if exists arrival_sms_at;
comment on column public.beacons.recipients is 'Names of the people the rider shared with, e.g. [{"name":"Mom"}]. Phone numbers stay on the rider''s phone and are never stored here.';

create or replace function public.start_beacon(p_dest_lat double precision, p_dest_lng double precision, p_dest_label text, p_recipients jsonb, p_hours integer default 12)
returns table (id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  hours integer := least(24, greatest(1, coalesce(p_hours, 12)));
  clean jsonb;
  tok text;
begin
  if me is null then raise exception 'NOT_SIGNED_IN' using errcode = '28000'; end if;
  if (p_dest_lat is null) <> (p_dest_lng is null) then raise exception 'BAD_DESTINATION' using errcode = 'P0001'; end if;
  if p_recipients is null or jsonb_typeof(p_recipients) <> 'array' or jsonb_array_length(p_recipients) not between 1 and 5 then
    raise exception 'BAD_RECIPIENTS' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements(p_recipients) e where jsonb_typeof(e) <> 'object' or char_length(trim(coalesce(e ->> 'name', ''))) not between 1 and 40) then
    raise exception 'BAD_RECIPIENTS' using errcode = 'P0001';
  end if;
  -- keep only the name: anything else sent (such as a phone number) is dropped here
  select jsonb_agg(jsonb_build_object('name', trim(e ->> 'name'))) into clean from jsonb_array_elements(p_recipients) e;

  update public.beacons b set stopped_at = now()
   where b.user_id = me and b.stopped_at is null and b.arrived_at is null;

  tok := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=', '-_');
  return query
    insert into public.beacons as nb (user_id, token, dest_lat, dest_lng, dest_label, recipients, expires_at)
    values (me, tok, p_dest_lat, p_dest_lng, nullif(trim(p_dest_label), ''), clean, now() + make_interval(hours => hours))
    returning nb.id, nb.token, nb.expires_at;
end;
$$;
revoke execute on function public.start_beacon(double precision, double precision, text, jsonb, integer) from public, anon;
grant execute on function public.start_beacon(double precision, double precision, text, jsonb, integer) to authenticated;
