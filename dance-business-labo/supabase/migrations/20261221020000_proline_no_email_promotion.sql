begin;
alter table public.proline_coupon_tests drop constraint proline_coupon_tests_source_form_check;
alter table public.proline_coupon_tests add constraint proline_coupon_tests_source_form_check check(source_form='RhZyUPYX20');
alter table public.proline_coupon_tests add column expires_at timestamptz not null default (now()+interval '30 days'),
 add column stripe_customer_id text unique check(stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
 add column promotion_id text unique check(promotion_id ~ '^promo_[A-Za-z0-9]+$');
commit;
