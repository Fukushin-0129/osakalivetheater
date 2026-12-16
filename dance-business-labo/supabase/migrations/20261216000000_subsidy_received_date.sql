-- Preserve historical received flags without inventing bank receipt dates.
alter table public.student_payments
  add column if not exists subsidy_received_date date;

comment on column public.student_payments.subsidy_received_date is
  'Actual bank receipt date for the subsidy. Historical received rows may have an unknown date (NULL).';

do $$
begin
  if not exists (select 1 from pg_constraint
    where conrelid = 'public.student_payments'::regclass
      and conname = 'student_payments_subsidy_received_date_check') then
    alter table public.student_payments
      add constraint student_payments_subsidy_received_date_check
      check (subsidy_received_date is null or (subsidy_received and subsidy_amount > 0));
  end if;
end $$;
