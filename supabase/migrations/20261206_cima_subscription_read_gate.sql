begin;
-- Keep CRM records available after renewal while enforcing active access on direct reads.
do $$
declare table_name text;
begin
 foreach table_name in array array['crm_settings','crm_customers','crm_interactions','crm_leads','crm_orders','crm_tasks','crm_events','crm_field_definitions','crm_information_states']
 loop
  -- Some installations use the core workspace without adaptive fields.
  if to_regclass(format('public.%I',table_name)) is null then continue; end if;
  execute format('drop policy if exists crm_active_subscription_read on public.%I',table_name);
  execute format('create policy crm_active_subscription_read on public.%I as restrictive for select to authenticated using ((select public.has_active_crm()) or (select public.is_admin()))',table_name);
 end loop;
end $$;
commit;
