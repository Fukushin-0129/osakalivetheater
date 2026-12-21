begin;
create table public.lesson_reservation_tests (
 id uuid primary key,
 user_id uuid not null references auth.users(id),
 student_id uuid not null references public.students(id),
 lesson_id uuid not null,
 lesson_title text not null,
 scheduled_at text not null,
 location text,
 session_id text unique check (session_id ~ '^cs_test_[A-Za-z0-9]+$' and length(session_id)<=255),
 amount_jpy integer not null default 5000 check(amount_jpy=5000),
 ticket_count integer not null default 4 check(ticket_count=4),
 status text not null default 'selected' check(status in ('selected','pending','completed')),
 created_at timestamptz not null default now(),
 confirmed_at timestamptz,
 check((status='completed')=(confirmed_at is not null)),
 check(status='selected' or session_id is not null)
);
alter table public.lesson_reservation_tests enable row level security;
revoke all on public.lesson_reservation_tests from public,anon,authenticated;
grant select,insert,update on public.lesson_reservation_tests to service_role;
comment on table public.lesson_reservation_tests is 'Owner-only isolated sandbox: one order and one test reservation per attempt; never real tickets, reservations, attendance or revenue.';
commit;
