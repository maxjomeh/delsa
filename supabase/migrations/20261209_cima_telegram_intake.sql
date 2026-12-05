create table public.crm_telegram_contacts (
  tenant_id uuid not null,
  bot_id text not null,
  sender_id text not null,
  customer_id uuid not null,
  primary key (tenant_id, bot_id, sender_id),
  foreign key (tenant_id, customer_id)
    references public.crm_customers (tenant_id, id) on delete cascade
);

alter table public.crm_telegram_contacts enable row level security;
revoke all on public.crm_telegram_contacts from public, anon, authenticated;
grant select, insert on public.crm_telegram_contacts to service_role;

create function public.crm_receive_telegram(
  p_tenant uuid, p_bot text, p_sender text, p_message text,
  p_name text, p_body text, p_occurred timestamptz
) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_customer uuid;
  v_event text := 'telegram-bot:' || p_bot || ':' || p_sender || ':' || p_message;
begin
  if not exists (
    select 1 from public.customer_subscriptions s
    join public.store_products p on p.id = s.product_id
    where s.customer_id = p_tenant and p.service_code = 'crm'
      and s.starts_at <= now() and s.expires_at > now()
  ) then
    return;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_tenant::text || ':' || p_bot || ':' || p_sender, 0)
  );

  select customer_id into v_customer from public.crm_telegram_contacts
  where tenant_id = p_tenant and bot_id = p_bot and sender_id = p_sender;

  if v_customer is null then
    insert into public.crm_customers (tenant_id, name) values (p_tenant, p_name)
      returning id into v_customer;
    insert into public.crm_telegram_contacts (tenant_id, bot_id, sender_id, customer_id)
      values (p_tenant, p_bot, p_sender, v_customer);
  end if;

  insert into public.crm_interactions
    (tenant_id, customer_id, channel, direction, kind, body, external_event_id, occurred_at)
  values (p_tenant, v_customer, 'telegram', 'inbound', 'message', p_body, v_event, p_occurred)
  on conflict (tenant_id, channel, external_event_id) do nothing;
end;
$$;

revoke all on function public.crm_receive_telegram(uuid,text,text,text,text,text,timestamptz) from public, anon, authenticated;
grant execute on function public.crm_receive_telegram(uuid,text,text,text,text,text,timestamptz) to service_role;
