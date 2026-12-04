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
    ('crm_zernio_history_jobs', 'conversation_cursor_history'),
    ('crm_zernio_history_jobs', 'message_cursor_history'),
    ('sima_human_review_cases', 'conversation_version'),
    ('sima_knowledge_entries', 'revision'),
    ('sima_copilot_feedback', 'learning_question'),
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
    from pg_catalog.pg_attribute a
    join pg_catalog.pg_class c on c.oid = a.attrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = required.relation
      and a.attname = required.column_name
      and a.attnum > 0
      and not a.attisdropped
  );

  if missing is not null then
    raise exception 'Missing or unreadable CIMA prerequisites: %', missing;
  end if;
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.sima_copilot_feedback'::regclass
      and conname = 'sima_copilot_feedback_learning_check' and convalidated
  ) or has_table_privilege('anon','public.sima_copilot_feedback','SELECT,INSERT,UPDATE,DELETE')
    or has_table_privilege('authenticated','public.sima_copilot_feedback','SELECT,INSERT,UPDATE,DELETE') then
    raise exception 'Phase 4 feedback schema or permissions are invalid';
  end if;
  if not exists (
    select 1 from pg_catalog.pg_trigger
    where tgrelid = 'public.sima_message_outbox'::regclass
      and tgname = 'sima_prospective_send_hold_trg'
      and tgfoid = to_regprocedure('public.sima_prospective_send_hold()')
      and tgtype = 7 and tgenabled in ('O', 'A')
  ) then raise exception 'Phase 5 automatic delivery hold is missing or disabled'; end if;
  if not public.cima_release_auto_off() then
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
