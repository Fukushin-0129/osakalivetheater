-- Targeted historical repair approved by the owner on 2026-12-13.
-- Before: 2026-11-04 used 3/4; 2026-11-25 used 0/4; 2026-12-11 used 0/4.
-- Nov 4 auto-renewal was issued after that day's attendance exhausted the prior card.
-- Nov 6/13/20 account for the 3 recorded uses. Repair only the next four uses.
-- After: November cards used 4/4 and 3/4. December card unchanged. No income changes.
begin;
do $$
declare
  sid constant uuid := '4f59130f-c3fa-4c84-b56a-4fc7e863d5f2';
  old_card constant uuid := '0ff8b23b-9127-45cc-ada4-78cf37613bf5';
  next_card constant uuid := 'ba09b10b-cf0a-468f-8700-3f9479689a65';
  payment constant uuid := '3e597f8b-8584-4302-b2b3-84039e94b8bb';
  rec record; target_card uuid; n integer; payments_before text; sales_before text;
begin
  perform pg_advisory_xact_lock(hashtextextended(sid::text,4242));
  perform 1 from public.student_tickets where student_id=sid for update;
  -- Safe to re-run after the repair, including after later normal attendance.
  if (select count(*) from public.attendance_ticket_usage u join public.attendance a on a.id=u.attendance_id join public.lessons l on l.id=a.lesson_id
      where u.student_id=sid and u.state='charged' and a.ticket_used and a.status='present'
      and ((l.scheduled_at::date='2026-11-25' and u.ticket_id=old_card)
       or (l.scheduled_at::date in ('2026-11-27','2026-12-04','2026-12-11') and u.ticket_id=next_card)))=4 then return; end if;
  if not exists(select 1 from public.student_tickets where id=old_card and student_id=sid and total_count=4 and used_count=3)
    or not exists(select 1 from public.student_tickets where id=next_card and student_id=sid and total_count=4 and used_count=0)
    or not exists(select 1 from public.student_tickets where id='d570aed1-7969-43a0-ba64-2498f60a203d' and student_id=sid and total_count=4 and used_count=0)
  then raise exception 'Ticket baseline changed; re-check before correcting'; end if;
  select md5(jsonb_agg(to_jsonb(p) order by id)::text) into payments_before from public.student_payments p;
  select md5(jsonb_agg(to_jsonb(t) order by id)::text) into sales_before from public.transactions t;
  n:=0;
  for rec in select a.id,a.lesson_id,l.scheduled_at::date as day,u.state,u.ticket_id,a.ticket_used
    from public.attendance a join public.lessons l on l.id=a.lesson_id
    join public.attendance_ticket_usage u on u.student_id=a.student_id and u.lesson_id=a.lesson_id
    where a.student_id=sid and a.status='present' and l.scheduled_at::date in ('2026-11-25','2026-11-27','2026-12-04','2026-12-11')
    order by l.scheduled_at for update of a,u
  loop
    if rec.state<>'legacy' or rec.ticket_id is not null or rec.ticket_used then raise exception 'Attendance baseline changed'; end if;
    target_card:=case when rec.day='2026-11-25' then old_card else next_card end;
    update public.attendance_ticket_usage set ticket_id=target_card,state='charged',updated_at=now() where student_id=sid and lesson_id=rec.lesson_id;
    -- Trigger sees the charged receipt and cannot consume twice.
    update public.attendance set ticket_used=true where id=rec.id;
    n:=n+1;
  end loop;
  if n<>4 then raise exception 'Expected exactly four attendance records, found %',n; end if;
  update public.student_tickets set used_count=4 where id=old_card;
  update public.student_tickets set used_count=3 where id=next_card;
  -- The replacement card and pending payment already exist: do not issue again.
  if not exists(select 1 from public.student_payments where id=payment and student_id=sid and reference_id=next_card) then raise exception 'Renewal payment does not match'; end if;
  insert into public.attendance_ticket_renewals(source_ticket_id,next_ticket_id,payment_id) values(old_card,next_card,payment) on conflict do nothing;
  if not exists(select 1 from public.attendance_ticket_renewals where source_ticket_id=old_card and next_ticket_id=next_card and payment_id=payment) then raise exception 'Renewal receipt mismatch'; end if;
  if payments_before is distinct from (select md5(jsonb_agg(to_jsonb(p) order by id)::text) from public.student_payments p)
    or sales_before is distinct from (select md5(jsonb_agg(to_jsonb(t) order by id)::text) from public.transactions t)
  then raise exception 'Income/payment records changed unexpectedly'; end if;
end $$;
commit;
