begin;
create temp table fixture as select gen_random_uuid() owner_id,gen_random_uuid() other_id,gen_random_uuid() product;
grant select on fixture to authenticated;
insert into auth.users(id,email)
 select owner_id,'phase7-owner@example.invalid' from fixture union all select other_id,'phase7-other@example.invalid' from fixture;
insert into public.profiles(id) select owner_id from fixture union all select other_id from fixture on conflict (id) do nothing;
insert into public.store_products(id,name,service_code) select product,'QA CRM','crm' from fixture;
insert into public.customer_subscriptions(customer_id,product_id,plan,starts_at,expires_at)
 select owner_id,product,'month',now()-interval '2 days',now()-interval '1 day' from fixture
 union all select other_id,product,'month',now()-interval '1 day',now()+interval '1 day' from fixture;
insert into public.crm_customers(tenant_id,name) select owner_id,'Phase 7 fixture' from fixture;
grant select on public.customer_subscriptions to authenticated;
alter table public.customer_subscriptions enable row level security;
create policy phase7_fixture_own_subscription on public.customer_subscriptions
for select to authenticated using(customer_id=(select auth.uid()));
set local role authenticated;
select set_config('request.jwt.claim.sub',(select owner_id::text from fixture),true);
do $$ begin
 if public.has_active_crm() or exists(select 1 from public.crm_customers) then
  raise exception 'expired tenant can read CRM records';
 end if;
end $$;
reset role;
update public.customer_subscriptions set expires_at=now()+interval '1 day' where customer_id=(select owner_id from fixture);
set local role authenticated;
do $$ begin
 if not public.has_active_crm() or (select count(*) from public.crm_customers)<>1 then
  raise exception 'renewed tenant could not read retained CRM records';
 end if;
end $$;
select set_config('request.jwt.claim.sub',(select other_id::text from fixture),true);
do $$ begin
 if not public.has_active_crm() or exists(select 1 from public.crm_customers) then
  raise exception 'active tenant can read another tenant records';
 end if;
end $$;
rollback;
