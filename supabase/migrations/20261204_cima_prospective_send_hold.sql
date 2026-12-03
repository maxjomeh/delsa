-- Temporary fail-closed release gate. Human delivery remains unchanged.
-- Replace only after prospective delivery qualification has been validated.
begin;
create or replace function public.sima_prospective_send_hold() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.actor='cima_auto' then
  raise exception 'prospective_delivery_not_validated' using errcode='check_violation';
 end if;
 return new;
end $$;
revoke all on function public.sima_prospective_send_hold() from public,anon,authenticated;
drop trigger if exists sima_prospective_send_hold_trg on public.sima_message_outbox;
create trigger sima_prospective_send_hold_trg before insert on public.sima_message_outbox
for each row execute function public.sima_prospective_send_hold();
commit;
