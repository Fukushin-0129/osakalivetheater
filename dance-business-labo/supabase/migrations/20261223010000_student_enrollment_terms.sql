begin;
-- Offers can only be created and changed by the staff API (service_role); keep all existing RLS and grants.
alter table public.enrollment_pilot_offers drop constraint enrollment_pilot_offers_student_id_check;
alter table public.enrollment_pilot_offers drop constraint enrollment_pilot_offers_amount_jpy_check;
alter table public.enrollment_pilot_offers drop constraint enrollment_pilot_offers_discount_jpy_check;
alter table public.enrollment_pilot_offers add constraint enrollment_pilot_offers_discount_jpy_check check(discount_jpy in(0,1000));
alter table public.enrollment_pilot_offers add constraint enrollment_pilot_offers_amount_jpy_check check(amount_jpy=enrollment_fee_jpy+5000-discount_jpy);
create function public.configure_enrollment_terms(p_offer_id uuid,p_fee integer,p_discount integer,p_expected_attempt uuid,p_expected_session text)
returns void language plpgsql security definer set search_path='' as $$
declare o public.enrollment_pilot_offers%rowtype;
begin
 select * into o from public.enrollment_pilot_offers where id=p_offer_id for update;
 if not found or p_fee is null or p_fee not in(0,5000) or p_discount is null or p_discount not in(0,1000) then raise exception 'Invalid enrollment terms'; end if;
 if o.state='paid' then raise exception 'Already paid'; end if;
 if o.checkout_attempt is distinct from p_expected_attempt or o.session_id is distinct from p_expected_session then raise exception 'Offer changed'; end if;
 update public.enrollment_pilot_offers set enrollment_fee_jpy=p_fee,discount_jpy=p_discount,amount_jpy=p_fee+5000-p_discount,fee_configured_at=now(),session_id=null,state='ready',checkout_attempt=gen_random_uuid() where id=o.id;
end $$;
revoke all on function public.configure_enrollment_terms(uuid,integer,integer,uuid,text) from public,anon,authenticated;
grant execute on function public.configure_enrollment_terms(uuid,integer,integer,uuid,text) to service_role;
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
 values(o.student_id,5000-o.discount_jpy,paid_date,'ticket_purchase',card_id,'completed','4回チケット5,000円'||case when o.discount_jpy=1000 then '・LINEクーポン1,000円引き' else '・クーポン適用なし' end||case when o.enrollment_fee_jpy=0 then '・入会金無料特典併用' else '' end||' Stripe決済 [session:'||p_session_id||']') returning id into ticket_pay;
 insert into public.transactions(transaction_date,type,category,amount,description,student_id) values
 (paid_date,'income','チケット販売',5000-o.discount_jpy,'4回チケット（'||who||'） '||case when o.discount_jpy=1000 then 'LINEクーポン1,000円適用' else 'クーポン適用なし' end||' Stripe決済 [ref:'||ticket_pay::text||']',o.student_id);
 update public.enrollment_pilot_offers set state='paid',paid_at=p_paid_at,ticket_id=card_id,ticket_payment_id=ticket_pay,fee_payment_id=fee_pay where id=o.id;
 return jsonb_build_object('ticket_id',card_id,'already_recorded',false);
end $$;
commit;
