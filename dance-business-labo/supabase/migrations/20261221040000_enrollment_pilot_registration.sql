begin;
alter table public.enrollment_pilot_offers add column registered_user_id uuid references auth.users(id);
create function public.claim_enrollment_pilot(p_offer_id uuid,p_user_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare o public.enrollment_pilot_offers%rowtype;
begin
 select * into o from public.enrollment_pilot_offers where id=p_offer_id for update;
 if not found or not exists(select 1 from auth.users u join public.students s on lower(u.email)=lower(s.email) where u.id=p_user_id and u.email_confirmed_at is not null and s.id=o.student_id) then raise exception '登録済みのメールアドレスを確認してください。'; end if;
 if o.registered_user_id is not null and o.registered_user_id<>p_user_id then raise exception '登録アカウントを先生に確認してください。'; end if;
 insert into public.portal_access(user_id,student_id) values(p_user_id,o.student_id) on conflict(user_id,student_id) do nothing;
 update public.enrollment_pilot_offers set registered_user_id=p_user_id where id=o.id;
end $$;
revoke all on function public.claim_enrollment_pilot(uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_enrollment_pilot(uuid,uuid) to service_role;
commit;
