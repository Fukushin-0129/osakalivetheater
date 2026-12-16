begin;
create table if not exists public.transaction_categories (
 id uuid primary key default gen_random_uuid(),
 type text not null check (type in ('income','expense')),
 name text not null check (char_length(btrim(name)) between 1 and 40 and name=btrim(name)),
 is_active boolean not null default true,
 is_system boolean not null default false,
 created_at timestamptz not null default now(),
 unique(type,name)
);
alter table public.transaction_categories enable row level security;
do $$ begin
if not exists(select 1 from pg_policies where schemaname='public' and tablename='transaction_categories' and policyname='transaction_categories_admin') then
create policy transaction_categories_admin on public.transaction_categories
 for all to authenticated
 using (exists(select 1 from public.profiles where id=(select auth.uid()) and role='admin'))
 with check (exists(select 1 from public.profiles where id=(select auth.uid()) and role='admin'));
end if;
end $$;
grant select,insert,update,delete on public.transaction_categories to authenticated;
insert into public.transaction_categories(type,name,is_system) values
 ('income','レッスン収入',true),('income','体験レッスン収入',true),('income','チケット販売',true),
 ('income','グッズ',true),('income','助成金収入',true),('income','その他収入',true),
 ('expense','レッスン場代',true),('expense','体験レッスン代',true),('expense','会場費',true),
 ('expense','交通費',true),('expense','衣装・道具',true),('expense','広告費',true),
 ('expense','通信費',true),('expense','その他経費',true)
 on conflict(type,name) do nothing;
-- Existing ledger names remain selectable. Do not alter any historical transaction.
insert into public.transaction_categories(type,name)
 select distinct type,btrim(category) from public.transactions
 where type in ('income','expense') and char_length(btrim(category)) between 1 and 40
 on conflict(type,name) do nothing;
commit;
