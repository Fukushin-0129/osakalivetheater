begin;
create table public.proline_coupon_test_config(id integer primary key check(id=1),token_hash text not null check(token_hash ~ '^[0-9a-f]{64}$'));
create table public.proline_coupon_tests(
 id uuid primary key default gen_random_uuid(),
 email text not null unique check(email='osakalivetheater@yahoo.co.jp'),
 proline_uid text not null unique check(proline_uid='alexub'),
 source_form text not null check(source_form='mXWIQJkHTj'),
 status text not null default 'available' check(status in ('available','pending','used')),
 checkout_attempt uuid not null default gen_random_uuid(),
 session_id text unique check(session_id ~ '^cs_test_[A-Za-z0-9]+$'),
 user_id uuid references auth.users(id),student_id uuid references public.students(id),
 ticket_count integer not null default 4 check(ticket_count=4),
 amount_jpy integer not null default 4000 check(amount_jpy=4000),
 discount_jpy integer not null default 1000 check(discount_jpy=1000),
 created_at timestamptz not null default now(),used_at timestamptz,
 check((status='used')=(used_at is not null)),
 check(status='available' or (session_id is not null and user_id is not null and student_id is not null))
);
alter table public.proline_coupon_test_config enable row level security;
alter table public.proline_coupon_tests enable row level security;
revoke all on public.proline_coupon_test_config,public.proline_coupon_tests from public,anon,authenticated;
grant select on public.proline_coupon_test_config to service_role;
grant select,insert,update on public.proline_coupon_tests to service_role;
comment on table public.proline_coupon_tests is 'Owner-only Proline coupon and Stripe sandbox order. Never real tickets, reservations or revenue.';
commit;
