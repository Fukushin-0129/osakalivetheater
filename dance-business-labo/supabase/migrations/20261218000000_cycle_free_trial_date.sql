begin;
alter table public.students add column if not exists cycle_free_trial_date date;
comment on column public.students.cycle_free_trial_date is 'Confirmed free trial date excluded from cycle rewards only; attendance and ticket usage remain unchanged';
do $$ begin if not exists(select 1 from public.students where id='b65816b5-33c7-4b86-9039-2cd1bb0bba0c' and joined_at::date='2026-12-04') then raise exception 'Student trial date changed'; end if; end $$;
update public.students set cycle_free_trial_date='2026-12-04' where id='b65816b5-33c7-4b86-9039-2cd1bb0bba0c';
commit;
