-- Scoped role for read-only production release catalog checks.
-- Production creation ran via Supabase MCP on 2026-12-01; kept here for reproducible isolated tests.
-- Intentionally NOLOGIN. Set LOGIN/PASSWORD through a protected administrative UI;
-- never add passwords or connection strings to Git or chat.
begin;
do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname='cima_release_catalog') then
    create role cima_release_catalog nologin noinherit nocreatedb nocreaterole noreplication nobypassrls;
  end if;
  execute format('grant connect on database %I to cima_release_catalog', current_database());
end $$;
grant usage on schema public to cima_release_catalog;
alter role cima_release_catalog set default_transaction_read_only = on;
alter role cima_release_catalog set statement_timeout = '15s';

-- Only expose the boolean safety predicate, not tenant settings or customer data.
create or replace function public.cima_release_auto_off()
returns boolean language sql stable security definer set search_path='' as $$
 select not exists(
   select 1 from public.sima_autonomy_settings where auto_enabled is distinct from false
 )
$$;
revoke all on function public.cima_release_auto_off() from public, anon, authenticated, service_role;
grant execute on function public.cima_release_auto_off() to cima_release_catalog;
revoke select on public.sima_autonomy_settings from cima_release_catalog;
commit;
