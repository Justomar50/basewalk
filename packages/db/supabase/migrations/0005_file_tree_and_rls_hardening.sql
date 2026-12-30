-- Persist top repository file paths alongside cached walkthroughs and harden RLS/trigger security.

alter table public.walkthroughs
  add column if not exists file_tree jsonb;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop policy if exists "Public git histories are readable" on public.git_histories;
create policy "Public git histories are readable"
  on public.git_histories
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.repositories r
      where r.id = git_histories.repository_id
        and r.is_private = false
    )
  );
