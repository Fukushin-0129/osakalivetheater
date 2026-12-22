begin;
alter table public.enrollment_pilot_offers add column enrollment_fee_jpy integer not null default 5000 check(enrollment_fee_jpy in(0,5000));
alter table public.enrollment_pilot_offers add column fee_configured_at timestamptz;
alter table public.enrollment_pilot_offers drop constraint enrollment_pilot_offers_amount_jpy_check;
alter table public.enrollment_pilot_offers add constraint enrollment_pilot_offers_amount_jpy_check check(amount_jpy=enrollment_fee_jpy+4000);
alter table public.enrollment_pilot_offers drop constraint enrollment_pilot_offers_check;
alter table public.enrollment_pilot_offers add constraint enrollment_pilot_offers_check check((state='paid')=(paid_at is not null and ticket_id is not null and ticket_payment_id is not null and (enrollment_fee_jpy=0 or fee_payment_id is not null)));
comment on column public.enrollment_pilot_offers.enrollment_fee_jpy is 'Admission payable: 5000 standard, 0 waived. Waiver of 5000 is retained here; no zero-value revenue is created. The ticket LINE discount of 1000 can be combined.';
create function public.configure_enrollment_pilot_fee(p_offer_id uuid,p_fee integer,p_expected_attempt uuid,p_expected_session text)
returns void language plpgsql security definer set search_path='' as $$
declare o public.enrollment_pilot_offers%rowtype;
begin
 select * into o from public.enrollment_pilot_offers where id=p_offer_id for update;
 if not found or o.student_id<>'cae99e68-9094-4c1c-ab1c-b3fc9730c7f8' or p_fee is null or p_fee not in(0,5000) then raise exception 'Invalid admission setting'; end if;
 if o.state='paid' then raise exception 'Already paid'; end if;
 if o.checkout_attempt is distinct from p_expected_attempt or o.session_id is distinct from p_expected_session then raise exception 'Offer changed'; end if;
 update public.enrollment_pilot_offers set enrollment_fee_jpy=p_fee,amount_jpy=p_fee+4000,fee_configured_at=now(),session_id=null,state='ready',checkout_attempt=gen_random_uuid() where id=o.id;
end $$;
revoke all on function public.configure_enrollment_pilot_fee(uuid,integer,uuid,text) from public,anon,authenticated;
grant execute on function public.configure_enrollment_pilot_fee(uuid,integer,uuid,text) to service_role;
create or replace function public.fulfill_enrollment_pilot(p_offer_id uuid,p_session_id text,p_paid_at timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.enrollment_pilot_offers%rowtype; k public.ticket_types%rowtype; card_id uuid; ticket_pay uuid; fee_pay uuid; paid_date date; who text;
begin
 select * into o from public.enrollment_pilot_offers where id=p_offer_id for update;
 if not found or p_session_id is null or p_session_id !~ '^cs_live_[A-Za-z0-9]+$' or o.session_id is distinct from p_session_id then raise exception 'Invalid paid session'; end if;
 if o.state='paid' then return jsonb_build_object('ticket_id',o.ticket_id,'already_recorded',true); end if;
 if o.state<>'pending' or p_paid_at is null then raise exception 'Invalid order state'; end if;
 select * into k from public.ticket_types where id=o.ticket_type_id;
 if not found or k.total_count<>4 or k.price<>5000 then raise exception 'Invalid ticket configuration'; end if;
 select name into who from public.students where id=o.student_id;
 paid_date:=(p_paid_at at time zone 'Asia/Tokyo')::date;
 insert into public.student_tickets(student_id,ticket_type_id,purchased_at,expires_at,total_count,used_count)
 values(o.student_id,k.id,paid_date,case when k.valid_days is null then null else paid_date+k.valid_days end,4,0) returning id into card_id;
 if o.enrollment_fee_jpy=5000 then
 insert into public.student_payments(student_id,amount,payment_date,payment_type,reference_id,status,notes)
 values(o.student_id,5000,paid_date,'manual',o.id,'completed','入会金 Stripe決済 [session:'||p_session_id||']') returning id into fee_pay;
 insert into public.transactions(transaction_date,type,category,amount,description,student_id) values(paid_date,'income','入会金',5000,'入会金（'||who||'） Stripe決済 [ref:'||fee_pay::text||']',o.student_id);
 end if;
 insert into public.student_payments(student_id,amount,payment_date,payment_type,reference_id,status,notes)
 values(o.student_id,4000,paid_date,'ticket_purchase',card_id,'completed','4回チケット5,000円・LINEクーポン1,000円引き'||case when o.enrollment_fee_jpy=0 then '・入会金無料特典併用' else '' end||' Stripe決済 [session:'||p_session_id||']') returning id into ticket_pay;
 insert into public.transactions(transaction_date,type,category,amount,description,student_id) values
 (paid_date,'income','チケット販売',4000,'4回チケット（'||who||'） LINEクーポン1,000円適用 Stripe決済 [ref:'||ticket_pay::text||']',o.student_id);
 update public.enrollment_pilot_offers set state='paid',paid_at=p_paid_at,ticket_id=card_id,ticket_payment_id=ticket_pay,fee_payment_id=fee_pay where id=o.id;
 return jsonb_build_object('ticket_id',card_id,'already_recorded',false);
end $$;
commit;
