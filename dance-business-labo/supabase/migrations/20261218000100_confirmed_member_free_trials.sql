begin;
do $$ begin if (select count(*) from public.students where id in ('c6529f9f-ebec-4622-bc0c-431f861256b0','c2210a08-cf85-4a9e-8a4f-c74c737c869b','fcbfdede-162b-4897-950a-37e78afac4e0','a4a8efe8-7495-4e21-8861-3ee78eee5b14','305da597-e6a1-499a-b0b1-b644ad4bccb4') and joined_at::date='2026-11-06') <> 5 then raise exception 'Trial dates changed'; end if; end $$;
update public.students set cycle_free_trial_date='2026-11-06' where id in ('c6529f9f-ebec-4622-bc0c-431f861256b0','c2210a08-cf85-4a9e-8a4f-c74c737c869b','fcbfdede-162b-4897-950a-37e78afac4e0','a4a8efe8-7495-4e21-8861-3ee78eee5b14','305da597-e6a1-499a-b0b1-b644ad4bccb4');
commit;
