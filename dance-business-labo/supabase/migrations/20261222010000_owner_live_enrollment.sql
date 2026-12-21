begin;
-- Enable only the already linked owner student in addition to Ohno. Private service-role access is unchanged.
alter table public.enrollment_pilot_offers drop constraint enrollment_pilot_offers_student_id_check;
alter table public.enrollment_pilot_offers add constraint enrollment_pilot_offers_student_id_check check(student_id in ('89f081ff-3814-4129-9610-920051b3b8e4','cae99e68-9094-4c1c-ab1c-b3fc9730c7f8'));
commit;
