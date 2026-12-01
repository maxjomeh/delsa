begin read only;
set local statement_timeout = '15s';
set local row_security = off;

do $gate$
declare
  missing text;
begin
  select string_agg(required.relation || '.' || required.column_name, ', ')
  into missing
  from (values
    ('profiles', 'id'),
    ('store_products', 'service_code'),
    ('customer_subscriptions', 'customer_id'),
    ('customer_subscriptions', 'product_id'),
    ('customer_subscriptions', 'starts_at'),
    ('customer_subscriptions', 'expires_at'),
    ('crm_customers', 'do_not_contact'),
    ('crm_interactions', 'external_event_id'),
    ('crm_zernio_contacts', 'participant_id'),
    ('crm_zernio_profiles', 'profile_id'),
    ('crm_zernio_events', 'payload'),
    ('sima_human_review_cases', 'conversation_version'),
    ('sima_knowledge_entries', 'revision'),
    ('sima_topics', 'activated_at'),
    ('sima_topic_outcomes', 'interaction_id'),
    ('sima_autonomy_settings', 'auto_enabled'),
    ('sima_message_outbox', 'status'),
    ('sima_message_outbox', 'actor'),
    ('sima_autonomy_settings', 'auto_hourly_cap'),
    ('sima_autonomy_settings', 'auto_customer_daily_cap')
  ) as required(relation, column_name)
  where not exists (
    select 1
    from information_schema.columns c
    where c.table_schema = 'public'
      and c.table_name = required.relation
      and c.column_name = required.column_name
  );

  if missing is not null then
    raise exception 'Missing or unreadable CIMA prerequisites: %', missing;
  end if;
  if exists (select 1 from public.sima_autonomy_settings where auto_enabled is distinct from false) then
    raise exception 'Tenant automatic replies must be off';
  end if;
  if to_regclass('public.sima_auto_answers') is null
     or to_regprocedure('public.sima_prepare_auto_send(uuid)') is null
     or to_regprocedure('public.sima_claim_auto_send(uuid)') is null
     or to_regprocedure('public.sima_claim_outbox_internal(uuid)') is null then
    raise exception 'Validated auto-send migration is required before promotion';
  end if;
  if exists (
    select 1
    from unnest(array['anon', 'authenticated']) as browser_roles(role_name)
    cross join unnest(array['sima_prepare_auto_send', 'sima_claim_auto_send', 'sima_claim_outbox_internal']) as functions(function_name)
    where has_function_privilege(role_name, 'public.' || function_name || '(uuid)', 'execute')
  ) then
    raise exception 'CIMA send RPCs must be inaccessible to browser roles';
  end if;
end
$gate$;

rollback;
