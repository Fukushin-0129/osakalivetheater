begin;
lock table public.attendance in share row exclusive mode;

-- Durable per-lesson receipts survive attendance deletion/recreation.
create table public.attendance_ticket_usage (
  lesson_id uuid not null, student_id uuid not null, attendance_id uuid not null,
  ticket_id uuid, state text not null check(state in ('charged','refunded','subscription','no_ticket','legacy')),
  updated_at timestamptz not null default now(), primary key(lesson_id,student_id)
);
create table public.attendance_ticket_renewals (
  source_ticket_id uuid primary key, next_ticket_id uuid not null,
  payment_id uuid not null, created_at timestamptz not null default now()
);
alter table public.attendance_ticket_usage enable row level security;
alter table public.attendance_ticket_renewals enable row level security;
revoke all on public.attendance_ticket_usage,public.attendance_ticket_renewals from public,anon,authenticated;
grant select on public.attendance_ticket_usage,public.attendance_ticket_renewals to authenticated;
grant all on public.attendance_ticket_usage,public.attendance_ticket_renewals to service_role;
create policy staff_read on public.attendance_ticket_usage for select to authenticated using(public.is_staff());
create policy staff_read on public.attendance_ticket_renewals for select to authenticated using(public.is_staff());
-- Historical consumption cannot safely be inferred. Do not change existing balances.
insert into public.attendance_ticket_usage(lesson_id,student_id,attendance_id,state)
select lesson_id,student_id,id,'legacy' from public.attendance where status in ('present','late');

create function public.sync_attendance_ticket() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  sid uuid; lid uuid; aid uuid; billable boolean; day date;
  receipt public.attendance_ticket_usage%rowtype; card public.student_tickets%rowtype;
  kind public.ticket_types%rowtype; next_id uuid; payment_id uuid;
begin
  if TG_OP='UPDATE' and (NEW.student_id<>OLD.student_id or NEW.lesson_id<>OLD.lesson_id or NEW.id<>OLD.id) then
    raise exception '出席の生徒・レッスンは変更できません。取り消して登録し直してください。';
  end if;
  if TG_OP='DELETE' then sid:=OLD.student_id; lid:=OLD.lesson_id; aid:=OLD.id; billable:=false;
  else sid:=NEW.student_id; lid:=NEW.lesson_id; aid:=NEW.id; billable:=NEW.status in ('present','late'); end if;
  if (billable or (TG_OP<>'INSERT' and OLD.status in ('present','late'))) and auth.role()='authenticated' and not public.is_staff() then
    raise exception '出席とチケット消化は管理者のみ変更できます。';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(sid::text,4242));
  -- BEFORE INSERT also runs for ON CONFLICT DO NOTHING/UPDATE. Settle only the
  -- actual insert, or the subsequent UPDATE trigger, never a discarded candidate.
  if TG_OP='INSERT' and exists(select 1 from public.attendance where lesson_id=lid and student_id=sid) then return NEW; end if;
  select * into receipt from public.attendance_ticket_usage where lesson_id=lid and student_id=sid for update;
  if receipt.state='legacy' then
    if TG_OP='DELETE' then return OLD; end if;
    NEW.ticket_used:=case when billable and TG_OP='UPDATE' then OLD.ticket_used else false end;
    return NEW;
  end if;
  if not billable then
    if receipt.state='charged' then
      update public.student_tickets set used_count=used_count-1 where id=receipt.ticket_id and used_count>0;
      if not found then raise exception 'チケット残数を戻せませんでした。出席の変更は保存していません。'; end if;
      update public.attendance_ticket_usage set state='refunded',updated_at=now() where lesson_id=lid and student_id=sid;
    end if;
    if TG_OP='DELETE' then return OLD; end if;
    NEW.ticket_used:=false; return NEW;
  end if;
  if receipt.state='charged' then NEW.ticket_used:=true; return NEW; end if;
  -- Existing forms store displayed lesson times as UTC wall-clock strings.
  select (scheduled_at at time zone 'UTC')::date into strict day from public.lessons where id=lid;
  if exists(select 1 from public.student_subscriptions where student_id=sid and status='active' and start_date<=day and (end_date is null or end_date>=day)) then
    insert into public.attendance_ticket_usage values(lid,sid,aid,null,'subscription',now())
    on conflict(lesson_id,student_id) do update set attendance_id=excluded.attendance_id,ticket_id=null,state='subscription',updated_at=now();
    NEW.ticket_used:=false; return NEW;
  end if;
  select * into card from public.student_tickets
  where student_id=sid and used_count<total_count and purchased_at<=day and (expires_at is null or expires_at>=day)
  order by expires_at nulls last,purchased_at,id limit 1 for update;
  if not found then
    insert into public.attendance_ticket_usage values(lid,sid,aid,null,'no_ticket',now())
    on conflict(lesson_id,student_id) do update set attendance_id=excluded.attendance_id,ticket_id=null,state='no_ticket',updated_at=now();
    NEW.ticket_used:=false; return NEW;
  end if;
  update public.student_tickets set used_count=used_count+1 where id=card.id;
  insert into public.attendance_ticket_usage values(lid,sid,aid,card.id,'charged',now())
  on conflict(lesson_id,student_id) do update set attendance_id=excluded.attendance_id,ticket_id=excluded.ticket_id,state='charged',updated_at=now();
  NEW.ticket_used:=true;
  if card.used_count+1=card.total_count and not exists(select 1 from public.attendance_ticket_renewals where source_ticket_id=card.id) then
    select * into strict kind from public.ticket_types where id=card.ticket_type_id;
    insert into public.student_tickets(student_id,ticket_type_id,purchased_at,expires_at,total_count,used_count)
    values(sid,kind.id,day,case when kind.valid_days is null then null else day+kind.valid_days end,kind.total_count,0) returning id into next_id;
    insert into public.student_payments(student_id,amount,payment_date,payment_type,reference_id,status,notes)
    values(sid,kind.price,day,'ticket_purchase',next_id,'pending',kind.name || ' 自動更新（要入金確認）') returning id into payment_id;
    insert into public.attendance_ticket_renewals values(card.id,next_id,payment_id,now());
  end if;
  return NEW;
end;
$$;
revoke all on function public.sync_attendance_ticket() from public,anon,authenticated;
create trigger sync_attendance_ticket before insert or update of status,student_id,lesson_id,ticket_used or delete
on public.attendance for each row execute function public.sync_attendance_ticket();

-- Block the old two-step counter writes from already-open browser tabs.
create function public.guard_ticket_counter() returns trigger language plpgsql set search_path='' as $$
begin
  if NEW.used_count is distinct from OLD.used_count and pg_catalog.pg_trigger_depth()<2 and auth.role()='authenticated' then
    raise exception 'チケット残数は出席と同時に更新します。画面を再読み込みしてください。';
  end if;
  return NEW;
end;
$$;
revoke all on function public.guard_ticket_counter() from public,anon,authenticated;
create trigger guard_ticket_counter before update of used_count on public.student_tickets
for each row execute function public.guard_ticket_counter();
commit;
