-- Run after the owner ledger migration. All synthetic rows are rolled back.
begin;
do $$
declare uid uuid; sid uuid; n int;
begin
  select u.id, s.id into strict uid, sid
  from auth.users u join public.portal_access a on a.user_id=u.id
  join public.students s on s.id=a.student_id
  where lower(u.email)='osakalivetheater@yahoo.co.jp'
    and regexp_replace(s.name,'[[:space:]　]','','g')='福山隆志';
  perform public.record_owner_test_order('cs_test_databaseVerification',uid,sid,'pending');
  if exists(select 1 from public.stripe_test_orders where session_id='cs_test_databaseVerification' and status='completed') then
    raise exception 'Unpaid credited';
  end if;
  perform public.record_owner_test_order('cs_test_databaseVerification',uid,sid,'completed');
  perform public.record_owner_test_order('cs_test_databaseVerification',uid,sid,'completed');
  perform public.record_owner_test_order('cs_test_databaseVerification',uid,sid,'pending');
  perform public.record_owner_test_order('cs_test_databaseVerification',uid,sid,'expired');
  select count(*) into n from public.stripe_test_orders
    where session_id='cs_test_databaseVerification' and status='completed'
      and amount_jpy=1000 and ticket_count=1 and paid_at is not null;
  if n<>1 then raise exception 'Duplicate or downgraded credit'; end if;
  begin
    perform public.record_owner_test_order('cs_test_invalidOwner',gen_random_uuid(),sid,'completed');
    raise exception 'Unexpected authorization';
  exception when others then
    if SQLERRM<>'Not a test payment participant' then raise; end if;
  end;
  begin
    perform public.record_owner_test_order('cs_live_invalid',uid,sid,'completed');
    raise exception 'Live checkout accepted';
  exception when check_violation then null;
  end;
  if has_table_privilege('authenticated','public.stripe_test_orders','INSERT')
    or has_function_privilege('authenticated','public.record_owner_test_order(text,uuid,uuid,text)','EXECUTE')
    or has_table_privilege('anon','public.stripe_test_orders','SELECT') then
    raise exception 'Client access was not revoked';
  end if;
end $$;
select 'PASS: atomic isolated credit, idempotency, owner and sandbox checks' as result;
rollback;
