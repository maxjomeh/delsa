-- Schema-only recovery from live catalog, 2026-12-01.
-- Apply in isolated reconstruction after profiles, store_products and crm_zernio_contacts exist.
-- Not a production migration.
begin;
alter table public.store_products add column if not exists service_code text;
alter table public.crm_zernio_contacts add column if not exists avatar_url text;
alter table public.crm_zernio_contacts add column if not exists username text;
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path to ''
as $function$
 select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin');
$function$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon,authenticated,service_role;
commit;
