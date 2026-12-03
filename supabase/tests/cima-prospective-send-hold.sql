begin;
create temporary table prospective_gate_test(actor text);
create trigger prospective_gate_test before insert on prospective_gate_test
for each row execute function public.sima_prospective_send_hold();
insert into prospective_gate_test values ('human');
do $$
begin
 begin
  insert into prospective_gate_test values ('cima_auto');
  raise exception 'automatic delivery unexpectedly permitted';
 exception when check_violation then
  if sqlerrm <> 'prospective_delivery_not_validated' then raise; end if;
 end;
 if (select count(*) from prospective_gate_test) <> 1 then
  raise exception 'unexpected delivery rows';
 end if;
end $$;
rollback;
