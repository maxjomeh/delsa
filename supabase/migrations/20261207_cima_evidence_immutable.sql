begin;
create or replace function public.sima_auto_answers_guard() returns trigger language plpgsql set search_path=public as $$
begin
 if tg_op='UPDATE' then
  if new.tenant_id<>old.tenant_id or new.review_id<>old.review_id or new.customer_id<>old.customer_id or new.topic_id<>old.topic_id
     or new.conversation_version<>old.conversation_version or new.mode<>old.mode
     or new.knowledge_revision is distinct from old.knowledge_revision or new.created_at is distinct from old.created_at
     or new.answer_text is distinct from old.answer_text or new.knowledge_entry_id is distinct from old.knowledge_entry_id then
   raise exception 'auto_answer_identity_is_immutable' using errcode='check_violation';
  end if;
  if new.status<>old.status and not (
      (old.status='queued' and new.status in('sent','rejected','unknown','failed'))
   or (old.status='unknown' and new.status in('sent','rejected'))) then
   raise exception 'auto_answer_status_transition_refused' using errcode='check_violation';
  end if;
  if old.wrong_marked_at is not null and new.wrong_marked_at is distinct from old.wrong_marked_at then
   raise exception 'auto_answer_wrong_mark_is_final' using errcode='check_violation';
  end if;
  new.updated_at:=now();
 end if;
 return new;
end $$;
revoke all on function public.sima_auto_answers_guard() from public,anon,authenticated;
commit;
