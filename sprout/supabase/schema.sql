-- Run once in the Supabase SQL editor. One row per account.
create table public.sprout_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null check (pg_column_size(data) < 1048576),
  version bigint not null default 1
);

-- The browser key is public, so these rules are what protect each person's data.
alter table public.sprout_state enable row level security;
revoke all on public.sprout_state from anon, authenticated;
grant select, insert, update on public.sprout_state to authenticated;

create policy "read own row" on public.sprout_state
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "create own row" on public.sprout_state
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update own row" on public.sprout_state
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
