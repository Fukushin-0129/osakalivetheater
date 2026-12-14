begin;
create table public.cash_ticket_receipts (
 request_id uuid primary key, payload jsonb not null, ticket_id uuid not null,
 payment_id uuid not null, created_at timestamptz not null default now()
);
alter table public.cash_ticket_receipts enable row level security;
revoke all on public.cash_ticket_receipts from public,anon,authenticated;
grant select on public.cash_ticket_receipts to authenticated;
create policy staff_read on public.cash_ticket_receipts for select to authenticated using(public.is_staff());

create function public.receive_cash_ticket(
 p_request_id uuid, p_student_id uuid, p_date date,
 p_type_id uuid default null, p_count integer default null, p_amount integer default null,
 p_payment_id uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 payload jsonb; prior public.cash_ticket_receipts%rowtype;
 kind public.ticket_types%rowtype; pay public.student_payments%rowtype;
 card public.student_tickets%rowtype; student_name text; txn_id uuid; txn_count integer;
 count_value integer; amount_value integer;
begin
 if not public.is_staff() then raise exception '管理者のみ記録できます。' using errcode='42501'; end if;
 if p_request_id is null or p_student_id is null or p_date is null then raise exception '生徒と受取日を指定してください。'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request_id::text,4243));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_student_id::text,4242));
 payload:=jsonb_build_object('student',p_student_id,'date',p_date,'type',p_type_id,'count',p_count,'amount',p_amount,'payment',p_payment_id);
 select * into prior from public.cash_ticket_receipts where request_id=p_request_id;
 if found then
  if prior.payload<>payload then raise exception '保存済みの入力と異なります。画面を再読み込みしてください。'; end if;
  return jsonb_build_object('ticket_id',prior.ticket_id,'payment_id',prior.payment_id,'already_recorded',true);
 end if;
 select name into student_name from public.students where id=p_student_id;
 if not found then raise exception '生徒が見つかりません。'; end if;
 if p_payment_id is not null then
  select * into pay from public.student_payments where id=p_payment_id and student_id=p_student_id and payment_type='ticket_purchase' for update;
  if not found then raise exception '入金記録が見つかりません。'; end if;
  select * into card from public.student_tickets where id=pay.reference_id and student_id=p_student_id for update;
  if not found then raise exception 'チケットとの紐付けを確認してください。'; end if;
  if pay.status not in ('pending','completed') then raise exception '入金状態を確認してください。'; end if;
  amount_value:=pay.amount;
 else
  select * into kind from public.ticket_types where id=p_type_id;
  if not found then raise exception 'チケット種別を選択してください。'; end if;
  count_value:=coalesce(p_count,kind.total_count); amount_value:=coalesce(p_amount,kind.price);
  if count_value is null or count_value<1 or count_value>10000 then raise exception '回数は1〜10000で入力してください。'; end if;
  if exists(select 1 from public.student_payments pp join public.student_tickets st on st.id=pp.reference_id
   where pp.student_id=p_student_id and pp.payment_type='ticket_purchase' and pp.status='pending' and st.ticket_type_id=p_type_id) then
   raise exception '同じ種別の入金確認待ちがあります。新しく発行せず「現金で入金確認」を使ってください。'; end if;
  insert into public.student_tickets(student_id,ticket_type_id,purchased_at,expires_at,total_count,used_count)
   values(p_student_id,kind.id,p_date,case when kind.valid_days is null then null else p_date+kind.valid_days end,count_value,0) returning * into card;
  insert into public.student_payments(student_id,amount,payment_date,payment_type,reference_id,status,notes)
   values(p_student_id,amount_value,p_date,'ticket_purchase',card.id,'pending',kind.name||' 現金受取') returning * into pay;
 end if;
 if amount_value is null or amount_value<1 then raise exception '金額は1円以上で入力してください。'; end if;
 select count(*),min(id::text)::uuid into txn_count,txn_id from public.transactions where description like '%[ref:'||pay.id::text||']%';
 if txn_count>1 then raise exception '売上記録が重複しています。台帳を確認してください。'; end if;
 if pay.status='completed' then
  if txn_count<>1 then raise exception '入金済みですが売上が見つかりません。台帳を確認してください。'; end if;
 else
  update public.student_payments set status='completed',payment_date=p_date,updated_at=now(),
   notes=coalesce(notes,'')||case when coalesce(notes,'') like '%現金受取%' then '' else ' 現金受取' end where id=pay.id;
  if txn_id is null then
   insert into public.transactions(transaction_date,type,category,amount,description,student_id)
    values(p_date,'income','チケット販売',amount_value,'チケット販売（'||student_name||'） 現金受取 [ref:'||pay.id::text||']',p_student_id) returning id into txn_id;
  else
   update public.transactions set transaction_date=p_date,type='income',category='チケット販売',amount=amount_value,
    description='チケット販売（'||student_name||'） 現金受取 [ref:'||pay.id::text||']',student_id=p_student_id where id=txn_id;
  end if;
 end if;
 insert into public.cash_ticket_receipts(request_id,payload,ticket_id,payment_id) values(p_request_id,payload,card.id,pay.id);
 return jsonb_build_object('ticket_id',card.id,'payment_id',pay.id,'already_recorded',false);
end $$;
revoke all on function public.receive_cash_ticket(uuid,uuid,date,uuid,integer,integer,uuid) from public,anon;
grant execute on function public.receive_cash_ticket(uuid,uuid,date,uuid,integer,integer,uuid) to authenticated;
commit;
