begin;
create or replace function public.crm_confirm_opportunity_followup(
 p_customer uuid, p_lead uuid, p_title text, p_due timestamptz
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 tenant uuid := auth.uid();
 c public.crm_customers%rowtype;
 task_id uuid;
begin
 if tenant is null or not public.has_active_crm() then
  raise exception 'crm_access_denied' using errcode='42501';
 end if;
 if p_title is null or length(btrim(p_title)) not between 1 and 200
   or p_due is null or p_due < now() or p_due > now()+interval '90 days' then
  raise exception 'crm_invalid_followup' using errcode='22023';
 end if;
 -- Serialize confirmations for the customer, including a concurrent opt-out.
 select * into c from public.crm_customers
 where id=p_customer and tenant_id=tenant for update;
 if not found or c.do_not_contact or c.status='closed' then
  raise exception 'crm_followup_contact_blocked' using errcode='P0001';
 end if;
 perform 1 from public.crm_leads
 where tenant_id=tenant and customer_id=p_customer and id=p_lead
  and stage in ('new','qualified','offered') for share;
 if not found then raise exception 'crm_followup_opportunity_closed' using errcode='P0001'; end if;
 select id into task_id from public.crm_tasks
 where tenant_id=tenant and customer_id=p_customer and status='scheduled'
 order by due_at,id limit 1;
 if found then return jsonb_build_object('id',task_id,'created',false); end if;
 insert into public.crm_tasks(tenant_id,customer_id,title,due_at,rule_snapshot)
 values(tenant,p_customer,btrim(p_title),p_due,jsonb_build_object('origin','owner_confirmed_opportunity','lead_id',p_lead))
 returning id into task_id;
 return jsonb_build_object('id',task_id,'created',true);
end $$;
revoke all on function public.crm_confirm_opportunity_followup(uuid,uuid,text,timestamptz) from public,anon;
grant execute on function public.crm_confirm_opportunity_followup(uuid,uuid,text,timestamptz) to authenticated;

create or replace function private.crm_cancel_confirmed_followups() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update public.crm_tasks set status='cancelled',result='توقف ارتباط با مشتری'
 where tenant_id=new.tenant_id and customer_id=new.id and status='scheduled'
  and rule_snapshot->>'origin'='owner_confirmed_opportunity';
 return new;
end $$;
revoke all on function private.crm_cancel_confirmed_followups() from public,anon,authenticated;
drop trigger if exists crm_cancel_confirmed_followups_trg on public.crm_customers;
create trigger crm_cancel_confirmed_followups_trg
after update of do_not_contact,status on public.crm_customers
for each row when ((new.do_not_contact and not old.do_not_contact) or
 (new.status='closed' and old.status is distinct from new.status))
execute function private.crm_cancel_confirmed_followups();
commit;
