-- Owner confirmed: Inaba/Sumi/Maeda paid 5000 on Dec 11; Okubo paid 5000 on Dec 9.
-- Each attended once on purchase day. Reuse three cash sales; add only Okubo's missing sale.
begin;
lock table public.transactions in share row exclusive mode;
do $$
declare
 item record; sale public.transactions%rowtype; kind public.ticket_types%rowtype;
 cardid uuid; payid uuid; saleid uuid; original_sale jsonb;
 sales_before bigint; rows_before bigint; added integer:=0;
begin
 select * into strict kind from public.ticket_types where id='875ca61a-0784-403b-aa86-e31dfa35f968' and total_count=4 and price=5000;
 select coalesce(sum(amount),0),count(*) into sales_before,rows_before from public.transactions where type='income';
 for item in select * from (values
 ('c2210a08-cf85-4a9e-8a4f-c74c737c869b'::uuid,'因幡 ひろみ','2026-12-11'::date,'84799a82-1560-45b1-bfb5-e4374c08799e'::uuid,'960b40ee-8430-4425-b011-9928ee918a04'::uuid),
 ('305da597-e6a1-499a-b0b1-b644ad4bccb4'::uuid,'隅 陽子','2026-12-11'::date,'84799a82-1560-45b1-bfb5-e4374c08799e'::uuid,'b9074fac-b694-45e2-9052-32ab24bc5408'::uuid),
 ('c6529f9f-ebec-4622-bc0c-431f861256b0'::uuid,'前田 佳江','2026-12-11'::date,'84799a82-1560-45b1-bfb5-e4374c08799e'::uuid,'30fcfa82-6982-42c8-8871-254444c73421'::uuid),
 ('fcbfdede-162b-4897-950a-37e78afac4e0'::uuid,'大久保 栞','2026-12-09'::date,'2ab5453d-4b30-48db-ae1e-ef1f20330e39'::uuid,'e141c5bb-77a8-4b8e-97cb-aa0f8910e001'::uuid)
 ) v(student_id,student_name,paid_date,lesson_id,repair_id)
 loop
  perform pg_advisory_xact_lock(hashtextextended(item.student_id::text,4242));
  if exists(select 1 from public.cash_ticket_receipts where request_id=item.repair_id) then continue; end if;
  if exists(select 1 from public.student_tickets where student_id=item.student_id) then raise exception 'Ticket baseline changed: %',item.student_name; end if;
  if not exists(select 1 from public.attendance a join public.attendance_ticket_usage u on u.student_id=a.student_id and u.lesson_id=a.lesson_id
    where a.student_id=item.student_id and a.lesson_id=item.lesson_id and a.status='present' and not a.ticket_used and u.state='legacy' and u.ticket_id is null) then
   raise exception 'Attendance baseline changed: %',item.student_name; end if;
  if item.student_name='大久保 栞' then
   if exists(select 1 from public.transactions where student_id=item.student_id and transaction_date=item.paid_date and type='income') then raise exception 'Okubo cash sale already exists'; end if;
   original_sale:=null;
  else
   select * into strict sale from public.transactions where id=item.repair_id and student_id=item.student_id and transaction_date=item.paid_date and type='income' and amount=5000 and category='レッスン収入' for update;
   if sale.description like '%[ref:%' then raise exception 'Cash sale already linked'; end if;
   original_sale:=to_jsonb(sale);
  end if;
  insert into public.student_tickets(student_id,ticket_type_id,purchased_at,expires_at,total_count,used_count)
   values(item.student_id,kind.id,item.paid_date,item.paid_date+kind.valid_days,4,0) returning id into cardid;
  insert into public.student_payments(student_id,amount,payment_date,payment_type,reference_id,status,notes)
   values(item.student_id,5000,item.paid_date,'ticket_purchase',cardid,'completed','現金受取・購入日出席1回（オーナー確認済み補正）') returning id into payid;
  if item.student_name='大久保 栞' then
   insert into public.transactions(transaction_date,type,category,amount,description,student_id,lesson_id)
    values(item.paid_date,'income','チケット販売',5000,'現金受取 - '||item.student_name||'（タップダンスレッスン） [ref:'||payid::text||']',item.student_id,item.lesson_id) returning id into saleid;
   added:=added+1;
  else
   saleid:=sale.id;
   update public.transactions set description=description||' [ref:'||payid::text||']' where id=saleid;
  end if;
  -- The purchase-day trigger links attendance and consumes exactly one use.
  insert into public.cash_ticket_receipts(request_id,payload,ticket_id,payment_id)
   values(item.repair_id,jsonb_build_object('repair','20261214_owner_confirmed','transaction_id',saleid,'original_transaction',original_sale),cardid,payid);
  if not exists(select 1 from public.student_tickets where id=cardid and used_count=1 and total_count=4) then raise exception 'First use not settled'; end if;
  if not exists(select 1 from public.attendance_ticket_usage where student_id=item.student_id and lesson_id=item.lesson_id and state='charged' and ticket_id=cardid) then raise exception 'Attendance not linked'; end if;
 end loop;
 if (select count(*) from public.transactions where type='income')<>rows_before+added
  or (select coalesce(sum(amount),0) from public.transactions where type='income')<>sales_before+5000*added then raise exception 'Unexpected sales delta'; end if;
end $$;
commit;
