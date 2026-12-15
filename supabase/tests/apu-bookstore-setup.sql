-- Standalone regression: use a NEW disposable PostgreSQL database only.
begin;
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated;
create table public.profiles(id uuid primary key);
create table public.store_products(id uuid primary key, name text);
create table public.customer_subscriptions(customer_id uuid, product_id uuid, starts_at timestamptz, expires_at timestamptz);

-- Narrow entitlement fixture matching supabase/apu-workspace.sql.
alter table public.store_products add column service_code text;
create schema private;
grant usage on schema private to authenticated;
create function private.has_active_apu() returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and exists(select 1 from public.customer_subscriptions s join public.store_products p on p.id=s.product_id where s.customer_id=auth.uid() and s.starts_at<=now() and s.expires_at>now() and p.service_code='apu');
$$;
revoke all on function private.has_active_apu() from public,anon;
grant execute on function private.has_active_apu() to authenticated;
create function public.has_active_apu() returns boolean language sql stable security invoker set search_path='' as $$ select private.has_active_apu(); $$;
revoke all on function public.has_active_apu() from public,anon;
grant execute on function public.has_active_apu() to authenticated;
\ir ../migrations/20261214_apu_bookstore_setup.sql

insert into public.profiles values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000003');
insert into public.store_products values ('00000000-0000-4000-8000-000000000004','APU','apu');
insert into public.customer_subscriptions values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000004',now()-interval '1 day',now()+interval '1 day'),
 ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000004',now()-interval '1 day',now()+interval '1 day'),
 ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000004',now()-interval '2 days',now()-interval '1 day');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
insert into public.apu_customer_setup values (auth.uid(),'bookstore','digify',array['qoqnoos'],null);
insert into public.apu_customer_setup values (auth.uid(),'bookstore','digify',array['qoqnoos','gostaresh'],null)
 on conflict (user_id) do update set sources=excluded.sources;
do $$
begin
 if not exists(select 1 from public.apu_customer_setup where platform='digify' and sources=array['qoqnoos','gostaresh'])
 then raise exception 'Owner could not read back the setup'; end if;
 begin
  update public.apu_customer_setup set sources='{}', source_url=null;
  raise exception 'Missing source accepted';
 exception when check_violation then null; end;
 begin
  update public.apu_customer_setup set sources=array['qoqnoos','qoqnoos'];
  raise exception 'Duplicate source accepted';
 exception when check_violation then null; end;
 begin
  update public.apu_customer_setup set source_url='https://user:pass@source.example/';
  raise exception 'URL containing credentials accepted';
 exception when check_violation then null; end;
end $$;
update public.apu_customer_setup set sources='{}', source_url='https://source.example/catalog?q=1';

set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
do $$
begin
 if exists(select 1 from public.apu_customer_setup) then raise exception 'Foreign setup is readable'; end if;
 update public.apu_customer_setup set platform='wordpress';
 if found then raise exception 'Foreign setup was edited'; end if;
 begin
  insert into public.apu_customer_setup values ('00000000-0000-4000-8000-000000000001','bookstore','digify',array['qoqnoos'],null)
   on conflict (user_id) do update set sources=excluded.sources;
  raise exception 'Foreign setup was upserted';
 exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000003';
do $$
begin
 begin
  insert into public.apu_customer_setup values (auth.uid(),'bookstore','digify',array['qoqnoos'],null);
  raise exception 'Expired entitlement allowed an insert';
 exception when insufficient_privilege then null; end;
end $$;
rollback;
