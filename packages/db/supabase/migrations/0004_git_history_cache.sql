-- Persistent cache for Git History Storyteller results keyed by repo, commit SHA, language, and audience mode.

create table if not exists public.git_histories (
  id uuid primary key default gen_random_uuid(),
  repository_id uuid not null references public.repositories(id) on delete cascade,
  commit_sha text not null,
  language text not null check (language in ('en', 'ar')),
  audience_mode text not null default 'beginner' check (audience_mode in ('beginner', 'developer', 'founder')),
  story jsonb not null,
  stats jsonb not null default '{}'::jsonb,
  model_used text not null,
  created_at timestamptz not null default now(),
  unique (repository_id, commit_sha, language, audience_mode)
);

create index if not exists idx_git_histories_lookup
  on public.git_histories (repository_id, commit_sha, language, audience_mode);

alter table public.git_histories enable row level security;

drop policy if exists "Public git histories are readable" on public.git_histories;
create policy "Public git histories are readable"
  on public.git_histories
  for select
  using (
    exists (
      select 1
      from public.repositories r
      where r.id = repository_id
        and r.is_private = false
    )
  );
