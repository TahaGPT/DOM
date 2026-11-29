-- F3.8: rescue_tags, rescue_tag_scans, RLS, get_rescue_tag_by_token RPC, delete_user_data() update
-- ---------------------------------------------------------------------------

-- 1. rescue_tags table
create table public.rescue_tags (
  id             uuid primary key default gen_random_uuid(),
  rider_id       uuid not null references auth.users (id) on delete cascade,
  token          text not null unique check (char_length(token) >= 16 and char_length(token) <= 64),
  show_contacts  uuid[] not null default '{}',
  medical_note   text check (medical_note is null or char_length(medical_note) <= 200),
  active         boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  revoked_at     timestamptz
);

comment on table public.rescue_tags is 'Rescue Tag QR sticker & lock-screen card config (F3.8).';

create index rescue_tags_rider_idx on public.rescue_tags (rider_id, created_at desc);

create trigger rescue_tags_updated_at
  before update on public.rescue_tags
  for each row execute procedure public.set_updated_at();

-- 2. rescue_tag_scans table
create table public.rescue_tag_scans (
  id          uuid primary key default gen_random_uuid(),
  tag_id      uuid not null references public.rescue_tags (id) on delete cascade,
  scanned_at  timestamptz not null default now(),
  notified    boolean not null default false
);

comment on table public.rescue_tag_scans is 'Audit log of Rescue Tag scans & bystander notifications (F3.8).';

create index rescue_tag_scans_tag_idx on public.rescue_tag_scans (tag_id, scanned_at desc);

-- 3. RLS: rescue_tags — rider owns their rows
alter table public.rescue_tags enable row level security;

create policy "rescue_tags: rider select"
  on public.rescue_tags for select
  using (auth.uid() = rider_id);

create policy "rescue_tags: rider insert"
  on public.rescue_tags for insert
  with check (auth.uid() = rider_id);

create policy "rescue_tags: rider update"
  on public.rescue_tags for update
  using (auth.uid() = rider_id)
  with check (auth.uid() = rider_id);

create policy "rescue_tags: rider delete"
  on public.rescue_tags for delete
  using (auth.uid() = rider_id);

revoke all on public.rescue_tags from anon, authenticated;
grant select, insert, update, delete on public.rescue_tags to authenticated;

-- 4. RLS: rescue_tag_scans — rider reads scans for their tags
alter table public.rescue_tag_scans enable row level security;

create policy "rescue_tag_scans: rider select"
  on public.rescue_tag_scans for select
  using (
    exists (
      select 1 from public.rescue_tags rt
      where rt.id = rescue_tag_scans.tag_id
        and rt.rider_id = auth.uid()
    )
  );

revoke all on public.rescue_tag_scans from anon, authenticated;
grant select on public.rescue_tag_scans to authenticated;

-- 5. Security-definer RPC: public page reads only allowed fields by token
create or replace function public.get_rescue_tag_by_token(p_token text)
returns table (
  first_name    text,
  medical_note  text,
  contacts      jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tag       public.rescue_tags%rowtype;
  v_name      text;
  v_contacts  jsonb;
begin
  if p_token is null or char_length(trim(p_token)) = 0 then
    return;
  end if;

  select * into v_tag
  from public.rescue_tags rt
  where rt.token = p_token
    and rt.active = true
    and rt.revoked_at is null
  limit 1;

  if not found then
    return;
  end if;

  -- Log scan
  insert into public.rescue_tag_scans (tag_id, notified)
  values (v_tag.id, false);

  -- First name only
  select split_part(coalesce(nullif(trim(p.display_name), ''), 'Rider'), ' ', 1)
  into v_name
  from public.profiles p
  where p.id = v_tag.rider_id;

  -- Chosen contacts only
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', ec.id,
        'name', ec.name,
        'phone_e164', ec.phone_e164
      )
      order by ec.sort_order asc, ec.created_at asc
    ),
    '[]'::jsonb
  )
  into v_contacts
  from public.emergency_contacts ec
  where ec.user_id = v_tag.rider_id
    and ec.deleted_at is null
    and ec.id = any(v_tag.show_contacts);

  first_name := coalesce(nullif(trim(v_name), ''), 'Rider');
  medical_note := nullif(trim(v_tag.medical_note), '');
  contacts := coalesce(v_contacts, '[]'::jsonb);
  return next;
end;
$$;

revoke all on function public.get_rescue_tag_by_token(text) from public;
grant execute on function public.get_rescue_tag_by_token(text) to anon, authenticated;

-- 6. Extend delete_user_data() to include rescue_tag_scans & rescue_tags
create or replace function public.delete_user_data(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.rescue_tag_scans rts
    using public.rescue_tags rt
    where rts.tag_id = rt.id and rt.rider_id = target;
  delete from public.rescue_tags where rider_id = target;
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

