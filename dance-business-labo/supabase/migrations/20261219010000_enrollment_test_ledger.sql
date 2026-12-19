begin;

-- Deliberately separate from student_tickets, student_payments and transactions.
-- One completed order is BOTH one test ticket and one test sales entry.
create table public.stripe_enrollment_test_orders (
  session_id text primary key check (session_id ~ '^cs_test_[A-Za-z0-9]+$' and length(session_id) <= 255),
  user_id uuid not null references auth.users(id),
  student_id uuid not null references public.students(id),
  amount_jpy integer not null default 9000 check (amount_jpy = 9000),
  ticket_count integer not null default 4 check (ticket_count = 4),
  enrollment_jpy integer not null default 5000 check(enrollment_jpy=5000),
  ticket_jpy integer not null default 5000 check(ticket_jpy=5000),
  discount_jpy integer not null default 1000 check(discount_jpy=1000),
  status text not null check (status in ('pending', 'completed', 'expired')),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  check ((status = 'completed') = (paid_at is not null))
);
create index stripe_enrollment_test_orders_owner_idx on public.stripe_enrollment_test_orders(user_id, student_id, created_at desc);
alter table public.stripe_enrollment_test_orders enable row level security;
revoke all on public.stripe_enrollment_test_orders from public, anon, authenticated;
grant select, insert, update on public.stripe_enrollment_test_orders to service_role;

create function public.record_owner_enrollment_test_order(p_session_id text, p_user_id uuid, p_student_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_status is null or p_status not in ('pending', 'completed', 'expired') then
    raise exception 'Invalid test order status';
  end if;
  if not exists (
    select 1 from auth.users u
    join public.portal_access a on a.user_id = u.id
    join public.students s on s.id = a.student_id
    where u.id = p_user_id and s.id = p_student_id
      and lower(u.email) = 'osakalivetheater@yahoo.co.jp'
      and u.email_confirmed_at is not null
      and regexp_replace(s.name, '[[:space:]　]', '', 'g') = '福山隆志'
  ) then
    raise exception 'Not a test payment participant';
  end if;
  insert into public.stripe_enrollment_test_orders as existing (session_id, user_id, student_id, status, paid_at)
  values (p_session_id, p_user_id, p_student_id, p_status, case when p_status = 'completed' then now() end)
  on conflict (session_id) do update set
    status = case when existing.status = 'completed' then existing.status else excluded.status end,
    paid_at = coalesce(existing.paid_at, excluded.paid_at)
  where existing.user_id = excluded.user_id and existing.student_id = excluded.student_id;
  if not found then raise exception 'Test order ownership mismatch'; end if;
end;
$$;
revoke all on function public.record_owner_enrollment_test_order(text, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.record_owner_enrollment_test_order(text, uuid, uuid, text) to service_role;
comment on table public.stripe_enrollment_test_orders is 'Owner-only Stripe sandbox orders. Never include in real tickets, revenue, or tax reports.';
commit;
