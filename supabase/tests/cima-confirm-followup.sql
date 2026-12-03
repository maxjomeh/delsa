begin;
create temp table fixture as select gen_random_uuid() owner_id,gen_random_uuid() other_id,
 gen_random_uuid() customer,gen_random_uuid() lead,gen_random_uuid() other_lead,gen_random_uuid() product;
grant select on fixture to authenticated;
insert into auth.users(id,email)
 select owner_id,'phase6-owner@example.invalid' from fixture union all select other_id,'phase6-other@example.invalid' from fixture;
insert into public.profiles(id) select owner_id from fixture union all select other_id from fixture on conflict (id) do nothing;
insert into public.store_products(id,name,service_code) select product,'QA CRM','crm' from fixture;
insert into public.customer_subscriptions(customer_id,product_id,plan,starts_at,expires_at)
 select owner_id,product,'month',now()-interval '1 day',now()+interval '1 day' from fixture
 union all select other_id,product,'month',now()-interval '1 day',now()+interval '1 day' from fixture;
insert into public.crm_customers(id,tenant_id,name,status) select customer,owner_id,'آزمایشی','active' from fixture;
insert into public.crm_leads(id,tenant_id,customer_id,title,stage)
 select lead,owner_id,customer,'فرصت آزمایشی','offered' from fixture
 union all select other_lead,owner_id,customer,'فرصت بسته','lost' from fixture;

-- Recreate the authenticated subscription read used by the hosted entitlement check.
grant select on public.customer_subscriptions to authenticated;
alter table public.customer_subscriptions enable row level security;
create policy phase6_fixture_own_subscription on public.customer_subscriptions
for select to authenticated using(customer_id=(select auth.uid()));
set local role authenticated;
select set_config('request.jwt.claim.sub',(select other_id::text from fixture),true);
do $$
begin
 begin
  perform public.crm_confirm_opportunity_followup(customer,lead,'پیگیری',now()+interval '1 hour') from fixture;
  raise exception 'cross-tenant follow-up accepted';
 exception when raise_exception then
  if sqlerrm<>'crm_followup_contact_blocked' then raise; end if;
 end;
end $$;

select set_config('request.jwt.claim.sub',(select owner_id::text from fixture),true);
do $$
declare first_result jsonb; second_result jsonb;
begin
 begin
  perform public.crm_confirm_opportunity_followup(customer,other_lead,'پیگیری',now()+interval '1 hour') from fixture;
  raise exception 'closed opportunity accepted';
 exception when raise_exception then
  if sqlerrm<>'crm_followup_opportunity_closed' then raise; end if;
 end;
 select public.crm_confirm_opportunity_followup(customer,lead,'پیگیری',now()+interval '1 hour') into first_result from fixture;
 select public.crm_confirm_opportunity_followup(customer,lead,'پیگیری',now()+interval '2 hours') into second_result from fixture;
 if first_result->>'created' <> 'true' or second_result->>'created' <> 'false' or first_result->>'id' <> second_result->>'id'
  or (select count(*) from public.crm_tasks where customer_id=(select customer from fixture))<>1 then
  raise exception 'follow-up insertion was not idempotent';
 end if;
 update public.crm_customers set do_not_contact=true where id=(select customer from fixture);
 if not exists(select 1 from public.crm_tasks where id=(first_result->>'id')::uuid and status='cancelled') then
  raise exception 'opt-out did not cancel the scheduled follow-up';
 end if;
 begin
  perform public.crm_confirm_opportunity_followup(customer,lead,'پیگیری',now()+interval '1 hour') from fixture;
  raise exception 'opted-out customer accepted';
 exception when raise_exception then
  if sqlerrm<>'crm_followup_contact_blocked' then raise; end if;
 end;
end $$;
reset role;
do $$
begin
 if has_function_privilege('anon','public.crm_confirm_opportunity_followup(uuid,uuid,text,timestamptz)','execute') then
  raise exception 'anonymous user can create follow-ups';
 end if;
end $$;
rollback;
