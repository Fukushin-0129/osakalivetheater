-- Owner confirmed bank receipts: 2026-09-30, 10-30 and 11-30, each JPY 4000.
-- The 2026-10-16 coupon purchase has an existing fully-used card but no payment/sale.
-- Restore ONLY its missing records; never issue a new card or change attendance.
begin;
lock table public.student_payments, public.transactions in share row exclusive mode;
do $$
declare
 sid constant uuid := '4f59130f-c3fa-4c84-b56a-4fc7e863d5f2';
 cardid constant uuid := '7a1e40f5-fb14-49b3-90d8-5a1db284a032';
 payid constant uuid := '8be315ff-697d-51d1-97dc-18545535691d';
 saleid constant uuid := '0c8c4e28-582b-5a8b-a46a-d9f61fc1b388';
 cards_before text; sales_before text; payments_before text;
begin
 perform pg_advisory_xact_lock(hashtextextended(sid::text,4242));
 if not exists(select 1 from public.students where id=sid and name='山本 琉翔') then
  raise exception 'Student baseline changed';
 end if;
 perform 1 from public.student_tickets where id=cardid and student_id=sid
   and purchased_at='2026-10-16' and total_count=4 and used_count=4 for update;
 if not found then raise exception 'October ticket baseline changed'; end if;
 if exists(select 1 from public.student_payments where id=payid) then
  if not exists(select 1 from public.student_payments where id=payid and student_id=sid
    and reference_id=cardid and payment_date='2026-10-16' and amount=4000
    and payment_type='ticket_purchase' and status='completed' and subsidy_amount=4000
    and subsidy_received and subsidy_received_date='2026-11-30')
   or not exists(select 1 from public.transactions where id=saleid and student_id=sid
    and transaction_date='2026-10-16' and type='income' and category='チケット販売'
    and amount=4000 and description like '%'||'[ref:'||payid::text||']%') then
   raise exception 'Previously repaired records changed; review manually';
  end if;
  return;
 end if;
 if exists(select 1 from public.student_payments where reference_id=cardid
   or (student_id=sid and payment_date='2026-10-16')) then
  raise exception 'October payment already exists; review before adding';
 end if;
 if exists(select 1 from public.transactions where id=saleid
   or (transaction_date='2026-10-16' and type='income' and amount=4000)) then
  raise exception 'Possible existing October sale; review before adding';
 end if;
 select md5(coalesce(jsonb_agg(to_jsonb(t) order by id)::text,'')) into cards_before from public.student_tickets t where student_id=sid;
 select md5(coalesce(jsonb_agg(to_jsonb(t) order by id)::text,'')) into sales_before from public.transactions t;
 select md5(coalesce(jsonb_agg(to_jsonb(t) order by id)::text,'')) into payments_before from public.student_payments t;
 insert into public.student_payments(id,student_id,amount,payment_date,payment_type,reference_id,status,subsidy_amount,subsidy_received,subsidy_received_date,notes)
 values(payid,sid,4000,'2026-10-16','ticket_purchase',cardid,'completed',4000,true,'2026-11-30',
 '10月16日助成クーポン利用分。11月30日4,000円入金確認済み（2026-12-16オーナー確認）。既存カードに紐づく不足記録を補正 [repair:20261216_yamamoto_october_subsidy]');
 insert into public.transactions(id,student_id,transaction_date,type,category,amount,description)
 values(saleid,sid,'2026-10-16','income','チケット販売',4000,
 'チケット販売（山本 琉翔）／吹田市助成クーポン・2026-11-30入金 [ref:'||payid::text||']');
 if cards_before is distinct from (select md5(coalesce(jsonb_agg(to_jsonb(t) order by id)::text,'')) from public.student_tickets t where student_id=sid)
   or sales_before is distinct from (select md5(coalesce(jsonb_agg(to_jsonb(t) order by id)::text,'')) from public.transactions t where id<>saleid)
   or payments_before is distinct from (select md5(coalesce(jsonb_agg(to_jsonb(t) order by id)::text,'')) from public.student_payments t where id<>payid) then
  raise exception 'Existing tickets, sales or payments changed unexpectedly';
 end if;
end $$;
commit;
