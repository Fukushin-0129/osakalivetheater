begin;
-- Cash may be recorded after attendance. Settle unconsumed attendance on receipt day.
create function public.settle_cash_ticket_purchase_day() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 card public.student_tickets%rowtype; pay public.student_payments%rowtype;
 item record; legacy_safe boolean;
begin
 select * into strict card from public.student_tickets where id=NEW.ticket_id;
 select * into strict pay from public.student_payments where id=NEW.payment_id;
 if pay.reference_id is distinct from card.id or pay.student_id is distinct from card.student_id or pay.status<>'completed' then
  raise exception '現金入金とチケットの対応を確認してください。'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(card.student_id::text,4242));
 -- A legacy receipt has unknown history. Only bootstrap a student's first-ever
 -- registered card with zero recorded uses. Never infer consumption on old cards.
 legacy_safe:=card.used_count=0 and not exists(select 1 from public.student_tickets t where t.student_id=card.student_id and t.id<>card.id);
 for item in
  select a.id,a.lesson_id,u.state from public.attendance a
  join public.lessons l on l.id=a.lesson_id
  join public.attendance_ticket_usage u on u.student_id=a.student_id and u.lesson_id=a.lesson_id
  where a.student_id=card.student_id and l.scheduled_at::date=pay.payment_date
   and a.status in ('present','late') and not coalesce(a.ticket_used,false)
   and (u.state='no_ticket' or (u.state='legacy' and legacy_safe))
  order by l.scheduled_at,a.id for update of a,u
 loop
  if item.state='legacy' then
   update public.attendance_ticket_usage set state='no_ticket',updated_at=now()
    where student_id=card.student_id and lesson_id=item.lesson_id;
  end if;
  -- Existing attendance trigger chooses the valid card and records the exact use.
  update public.attendance set status=status where id=item.id;
 end loop;
 return NEW;
end $$;
revoke all on function public.settle_cash_ticket_purchase_day() from public,anon,authenticated;
create trigger settle_cash_ticket_purchase_day after insert on public.cash_ticket_receipts
for each row execute function public.settle_cash_ticket_purchase_day();
commit;
