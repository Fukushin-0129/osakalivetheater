-- Owner confirmed on 2026-12-15: Watanabe couple used 2 each; Ishikawa/Nakamura used all 4.
-- Reuse the latest matching 4000-yen cash sales. Do not recreate old purchases or add revenue.
begin;
lock table public.transactions in share row exclusive mode;
do $$
declare
 item record; sale public.transactions%rowtype; kind public.ticket_types%rowtype;
 cardid uuid; payid uuid; entry record; n integer; sales_before text;
begin
 select * into strict kind from public.ticket_types where id='0f9fde0e-66a9-4373-97b9-86bab0a2f010' and total_count=4 and price=4000;
 select md5(jsonb_agg(to_jsonb(t)-'description' order by id)::text) into sales_before from public.transactions t;
 for item in select * from (values
 ('7607c656-d300-4913-bea8-1efc180b47ec'::uuid,'石川 ゆかり','2026-11-18'::date,'774b8ebd-dc62-4451-98bf-76c18549639f'::uuid,4,array['2026-11-18','2026-11-25','2026-12-02','2026-12-09']::date[]),
 ('3a7a781a-64bb-43c7-a26d-5fe45ae1ccc8'::uuid,'中村 希久子','2026-11-18'::date,'3d20286f-b049-44a9-8d45-298ce5695eb6'::uuid,4,array['2026-11-18','2026-11-25','2026-12-02','2026-12-09']::date[]),
 ('6127ee0c-9828-4e68-a7e0-6176c212dfae'::uuid,'渡辺　しんや','2026-10-30'::date,'e66e11e4-011b-42ce-976d-75a1534c3e3a'::uuid,2,array['2026-10-30','2026-11-27']::date[]),
 ('6f569eaa-88d9-4a4d-934e-759b0b0971fd'::uuid,'渡辺 麻里','2026-10-30'::date,'54371088-7b12-49fa-9659-7213ae21be65'::uuid,2,array['2026-10-30','2026-11-27']::date[])
 ) v(student_id,student_name,paid_date,sale_id,uses,lesson_dates)
 loop
  perform pg_advisory_xact_lock(hashtextextended(item.student_id::text,4242));
  if exists(select 1 from public.cash_ticket_receipts where request_id=item.sale_id) then continue; end if;
  if exists(select 1 from public.student_tickets where student_id=item.student_id) then raise exception 'Ticket baseline changed: %',item.student_name; end if;
  select * into strict sale from public.transactions where id=item.sale_id and student_id=item.student_id and transaction_date=item.paid_date and amount=4000 and type='income' and category='レッスン収入' for update;
  if sale.description like '%[ref:%' then raise exception 'Cash sale is already linked'; end if;
  -- Set the confirmed historical count directly. Replaying attendance here would
  -- issue an unpurchased next card at the fourth use and inflate available balance.
  insert into public.student_tickets(student_id,ticket_type_id,purchased_at,expires_at,total_count,used_count)
   values(item.student_id,kind.id,item.paid_date,item.paid_date+kind.valid_days,4,item.uses) returning id into cardid;
  insert into public.student_payments(student_id,amount,payment_date,payment_type,reference_id,status,notes)
   values(item.student_id,4000,item.paid_date,'ticket_purchase',cardid,'completed','現金受取・既存売上と使用履歴を補正（オーナー確認済み）') returning id into payid;
  n:=0;
  for entry in select a.id,a.lesson_id,a.ticket_used,u.state,u.ticket_id from public.attendance a
   join public.lessons l on l.id=a.lesson_id
   join public.attendance_ticket_usage u on u.student_id=a.student_id and u.lesson_id=a.lesson_id
   where a.student_id=item.student_id and l.scheduled_at::date=any(item.lesson_dates) and a.status='present'
   order by l.scheduled_at,a.id for update of a,u
  loop
   if entry.ticket_used or entry.state<>'legacy' or entry.ticket_id is not null then raise exception 'Attendance baseline changed: %',item.student_name; end if;
   update public.attendance_ticket_usage set state='charged',ticket_id=cardid,updated_at=now() where student_id=item.student_id and lesson_id=entry.lesson_id;
   update public.attendance set ticket_used=true where id=entry.id;
   n:=n+1;
  end loop;
  if n<>item.uses then raise exception 'Expected % uses, found % for %',item.uses,n,item.student_name; end if;
  update public.transactions set description=description||' [ref:'||payid::text||']' where id=sale.id;
  insert into public.cash_ticket_receipts(request_id,payload,ticket_id,payment_id)
   values(item.sale_id,jsonb_build_object('repair','20261215_owner_confirmed','original_transaction',to_jsonb(sale),'used_count',item.uses,'lesson_dates',item.lesson_dates),cardid,payid);
  if not exists(select 1 from public.student_tickets where id=cardid and used_count=item.uses and total_count=4) then raise exception 'Usage count changed unexpectedly'; end if;
 end loop;
 if sales_before is distinct from (select md5(jsonb_agg(to_jsonb(t)-'description' order by id)::text) from public.transactions t) then raise exception 'Sales amounts/dates/rows changed unexpectedly'; end if;
end $$;
commit;
