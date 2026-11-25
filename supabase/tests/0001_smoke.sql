-- F1.1 smoke test: extensions installed and app_config RLS behaves.  Run: pnpm test:db
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select has_extension('postgis', 'postgis is installed');
select has_extension('vector', 'pgvector is installed');
select has_extension('pg_cron', 'pg_cron is installed');
select has_table('public', 'app_config', 'app_config table exists');

set local role anon;
select ok((select count(*) from public.app_config) >= 2, 'anon can read app_config');
select throws_ok(
  $$ insert into public.app_config (key, value, description) values ('hack', 'true', 'x') $$,
  '42501', null, 'anon cannot insert into app_config'
);
update public.app_config set value = '"9.9.9"' where key = 'min_app_version'; -- RLS: no update policy → 0 rows
reset role;
select is(
  (select value from public.app_config where key = 'min_app_version'),
  '"0.1.0"'::jsonb, 'anon cannot update app_config (value unchanged)'
);

select * from finish();
rollback;
