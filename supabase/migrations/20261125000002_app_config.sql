-- F1.1 — remote feature flags / kill-switches (ARCHITECTURE §12)
-- Readable by every client (anon + authenticated). No write policy: only the service role (dashboard, Edge Functions) can change it.
create table public.app_config (
  key         text primary key check (key ~ '^[a-z][a-z0-9_]*$'),
  value       jsonb not null,
  description text not null,
  updated_at  timestamptz not null default now()
);

alter table public.app_config enable row level security;

create policy "app_config is readable by everyone"
  on public.app_config for select
  to anon, authenticated
  using (true);

insert into public.app_config (key, value, description) values
  ('crash_detection', '{"enabled": true, "sensitivityOverride": null}', 'Remote kill-switch and sensitivity override for crash detection (F3.1)'),
  ('min_app_version', '"0.1.0"', 'Clients older than this are asked to update');
