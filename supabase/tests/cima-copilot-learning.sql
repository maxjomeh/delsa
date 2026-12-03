begin;
create temp table fixture as select gen_random_uuid() tenant, gen_random_uuid() other_tenant,
 gen_random_uuid() customer, gen_random_uuid() message, gen_random_uuid() review, gen_random_uuid() candidate;
insert into auth.users(id,email) select tenant,'cima-fixture@example.invalid' from fixture union all select other_tenant,'cima-other@example.invalid' from fixture;
insert into public.profiles(id) select tenant from fixture union all select other_tenant from fixture on conflict (id) do nothing;
insert into public.crm_customers(id,tenant_id,name) select customer,tenant,'آزمایشی' from fixture;
insert into public.crm_interactions(id,tenant_id,customer_id,channel,direction,kind,body,occurred_at)
 select message,tenant,customer,'instagram','inbound','message','نشانی شعبه کجاست؟',now() from fixture;
insert into public.sima_human_review_cases(id,tenant_id,customer_id,account_id,channel,last_message_id,last_occurred_at,state)
 select f.review,f.tenant,f.customer,'aaaaaaaaaaaaaaaaaaaaaaaa','instagram',f.message,i.occurred_at,'awaiting_human'
 from fixture f join public.crm_interactions i on i.id=f.message;
insert into public.sima_response_candidates(id,tenant_id,review_id,customer_id,conversation_version,source_message_id,kind,risk_level)
 select candidate,tenant,review,customer,1,message,'no_knowledge','medium' from fixture;

do $test$
begin
 if exists (
  select 1 from unnest(array['anon','authenticated']) r(role_name)
  where has_table_privilege(r.role_name,'public.sima_copilot_feedback','SELECT,INSERT,UPDATE,DELETE')
 ) then raise exception 'Browser roles must not access feedback'; end if;

 begin
  insert into public.sima_copilot_feedback(tenant_id,candidate_id,review_id,reviewer_id,verdict,learning_question)
   select tenant,candidate,review,tenant,'edited','نشانی شعبه کجاست؟' from fixture;
  raise exception 'Correction without an answer was accepted';
 exception when check_violation then null; end;

 begin
  insert into public.sima_copilot_feedback(tenant_id,candidate_id,review_id,reviewer_id,verdict)
   select other_tenant,candidate,review,tenant,'incorrect' from fixture;
  raise exception 'Cross-tenant feedback was accepted';
 exception when foreign_key_violation then null; end;

 insert into public.sima_copilot_feedback(tenant_id,candidate_id,review_id,reviewer_id,verdict,learning_question,corrected_answer)
  select tenant,candidate,review,tenant,'edited','نشانی شعبه کجاست؟','خیابان دوم، پلاک ۵' from fixture;

 begin
  insert into public.sima_copilot_feedback(tenant_id,candidate_id,review_id,reviewer_id,verdict)
   select tenant,candidate,review,tenant,'useful' from fixture;
  raise exception 'Duplicate feedback was accepted';
 exception when unique_violation then null; end;
end
$test$;

rollback;
