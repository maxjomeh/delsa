begin;
do $$
declare target uuid;
begin
 select id into target from public.sima_auto_answers limit 1;
 if target is null then raise exception 'missing synthetic auto answer fixture'; end if;
 begin
  update public.sima_auto_answers set knowledge_revision=coalesce(knowledge_revision,0)+1 where id=target;
  raise exception 'revision mutation accepted';
 exception when check_violation then
  if sqlerrm <> 'auto_answer_identity_is_immutable' then raise; end if;
 end;
 begin
  update public.sima_auto_answers set created_at=created_at-interval '1 day' where id=target;
  raise exception 'timestamp mutation accepted';
 exception when check_violation then
  if sqlerrm <> 'auto_answer_identity_is_immutable' then raise; end if;
 end;
 update public.sima_auto_answers set updated_at=now() where id=target;
end $$;
rollback;
