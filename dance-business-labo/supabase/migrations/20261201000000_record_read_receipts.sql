-- Historical records start untracked. New and edited records notify the student.
alter table public.student_records
  add column portal_revision uuid,
  add column portal_read_at timestamptz;
alter table public.student_records alter column portal_revision set default gen_random_uuid();

create function public.track_student_record_revision()
returns trigger language plpgsql set search_path = '' as $$
begin
  if TG_OP = 'INSERT' then
    NEW.portal_revision := gen_random_uuid();
    NEW.portal_read_at := null;
  elsif (NEW.content, NEW.record_date, NEW.student_id)
      is distinct from (OLD.content, OLD.record_date, OLD.student_id) then
    NEW.portal_revision := gen_random_uuid();
    NEW.portal_read_at := null;
  else
    NEW.portal_revision := OLD.portal_revision;
    if coalesce(auth.role(), '') <> 'service_role' then
      NEW.portal_read_at := OLD.portal_read_at;
    end if;
  end if;
  return NEW;
end;
$$;

create trigger track_student_record_revision
before insert or update on public.student_records
for each row execute function public.track_student_record_revision();

notify pgrst, 'reload schema';
