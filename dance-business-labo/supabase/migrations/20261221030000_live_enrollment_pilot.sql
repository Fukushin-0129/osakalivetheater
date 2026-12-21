begin;
create table public.enrollment_pilot_offers(
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null unique references public.students(id) check(student_id='89f081ff-3814-4129-9610-920051b3b8e4'),
 access_token text not null unique check(access_token ~ '^[0-9a-f]{64}$'),
 ticket_type_id uuid not null references public.ticket_types(id) check(ticket_type_id='875ca61a-0784-403b-aa86-e31dfa35f968'),
 state text not null default 'ready' check(state in('ready','pending','paid')),
 checkout_attempt uuid not null default gen_random_uuid(),
 session_id text unique check(session_id ~ '^cs_live_[A-Za-z0-9]+$'),
 customer_id text unique,promotion_id text unique,
 expires_at timestamptz not null default now()+interval '30 days',
 ticket_id uuid unique references public.student_tickets(id),
 ticket_payment_id uuid unique references public.student_payments(id),
 fee_payment_id uuid unique references public.student_payments(id),
 amount_jpy integer not null default 9000 check(amount_jpy=9000),
 discount_jpy integer not null default 1000 check(discount_jpy=1000),
 paid_at timestamptz,created_at timestamptz not null default now(),
 check((state='paid')=(paid_at is not null and ticket_id is not null and ticket_payment_id is not null and fee_payment_id is not null))
);
create table public.enrollment_pilot_webhook_config(id integer primary key check(id=1),endpoint_id text not null,signing_secret text not null);
alter table public.enrollment_pilot_offers enable row level security;
alter table public.enrollment_pilot_webhook_config enable row level security;
revoke all on public.enrollment_pilot_offers,public.enrollment_pilot_webhook_config from public,anon,authenticated;
grant select,insert,update on public.enrollment_pilot_offers,public.enrollment_pilot_webhook_config to service_role;
create function public.fulfill_enrollment_pilot(p_offer_id uuid,p_session_id text,p_paid_at timestamptz)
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
 insert into public.student_payments(student_id,amount,payment_date,payment_type,reference_id,status,notes)
 values(o.student_id,5000,paid_date,'manual',o.id,'completed','入会金 Stripe決済 [session:'||p_session_id||']') returning id into fee_pay;
 insert into public.student_payments(student_id,amount,payment_date,payment_type,reference_id,status,notes)
 values(o.student_id,4000,paid_date,'ticket_purchase',card_id,'completed','4回チケット5,000円・LINEクーポン1,000円引き Stripe決済 [session:'||p_session_id||']') returning id into ticket_pay;
 insert into public.transactions(transaction_date,type,category,amount,description,student_id) values
 (paid_date,'income','入会金',5000,'入会金（'||who||'） Stripe決済 [ref:'||fee_pay::text||']',o.student_id),
 (paid_date,'income','チケット販売',4000,'4回チケット（'||who||'） LINEクーポン1,000円適用 Stripe決済 [ref:'||ticket_pay::text||']',o.student_id);
 update public.enrollment_pilot_offers set state='paid',paid_at=p_paid_at,ticket_id=card_id,ticket_payment_id=ticket_pay,fee_payment_id=fee_pay where id=o.id;
 return jsonb_build_object('ticket_id',card_id,'already_recorded',false);
end $$;
revoke all on function public.fulfill_enrollment_pilot(uuid,text,timestamptz) from public,anon,authenticated;
grant execute on function public.fulfill_enrollment_pilot(uuid,text,timestamptz) to service_role;
commit;
