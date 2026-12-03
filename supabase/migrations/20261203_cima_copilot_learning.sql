begin;
alter table public.sima_copilot_feedback
 add column if not exists learning_question text,
 drop constraint if exists sima_copilot_feedback_verdict_check,
 drop constraint if exists sima_copilot_feedback_learning_check;
alter table public.sima_copilot_feedback
 add constraint sima_copilot_feedback_verdict_check
  check(verdict in ('useful','incorrect','missing_knowledge','edited')),
 add constraint sima_copilot_feedback_learning_check
  check (
   (verdict <> 'edited' and learning_question is null)
   or (
    verdict = 'edited' and learning_question is not null and corrected_answer is not null
    and length(btrim(learning_question)) between 4 and 300
    and length(btrim(corrected_answer)) between 4 and 2000
   )
  );
commit;
