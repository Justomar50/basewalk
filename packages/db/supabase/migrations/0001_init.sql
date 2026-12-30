-- Basewalk Initial Schema (Supabase / PostgreSQL)
-- Run in Supabase SQL Editor or via `supabase db push`

create extension if not exists "pgcrypto";

-- Helper trigger function for updated_at timestamps
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Repositories indexed by Basewalk
create table if not exists public.repositories (
  id uuid primary key default gen_random_uuid(),
  owner text not null,
  name text not null,
  full_name text generated always as (lower(owner || '/' || name)) stored unique,
  description text,
  default_branch text not null default 'main',
  latest_commit_sha text,
  primary_language text,
  stars_count integer not null default 0,
  is_private boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_repositories_updated_at on public.repositories;
create trigger trg_repositories_updated_at
  before update on public.repositories
  for each row
  execute function public.set_updated_at();

-- 2. Generated Walkthroughs (cached per repo + commit_sha + language + audience_mode)
create table if not exists public.walkthroughs (
  id uuid primary key default gen_random_uuid(),
  repository_id uuid not null references public.repositories(id) on delete cascade,
  commit_sha text not null,
  language text not null default 'en' check (language in ('en', 'ar')),
  audience_mode text not null default 'beginner' check (audience_mode in ('beginner', 'developer', 'founder')),
  story jsonb,
  tldr text not null,
  architecture_mermaid text,
  setup_guide jsonb not null default '{}'::jsonb,
  tour_steps jsonb not null default '[]'::jsonb,
  onboarding_markdown text not null,
  model_used text not null,
  total_files_count integer not null default 0,
  analyzed_files_count integer not null default 0,
  created_at timestamptz not null default now(),
  unique (repository_id, commit_sha, language, audience_mode)
);

-- 3. Async Analysis Jobs (tracks progress for UI polling / streaming)
create table if not exists public.analysis_jobs (
  id uuid primary key default gen_random_uuid(),
  repository_id uuid not null references public.repositories(id) on delete cascade,
  commit_sha text not null,
  language text not null default 'en' check (language in ('en', 'ar')),
  audience_mode text not null default 'beginner' check (audience_mode in ('beginner', 'developer', 'founder')),
  status text not null default 'queued' check (status in ('queued', 'fetching', 'analyzing', 'verifying', 'completed', 'failed')),
  progress_pct integer not null default 0 check (progress_pct >= 0 and progress_pct <= 100),
  current_stage text,
  error_message text,
  walkthrough_id uuid references public.walkthroughs(id) on delete set null,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_analysis_jobs_repo_status
  on public.analysis_jobs (repository_id, status);

-- 4. Indexed Repo Files (foundation for citation lookups & Phase 1.5 RAG embeddings)
create table if not exists public.repo_files (
  id uuid primary key default gen_random_uuid(),
  repository_id uuid not null references public.repositories(id) on delete cascade,
  commit_sha text not null,
  path text not null,
  language text,
  size_bytes integer not null default 0,
  content_hash text not null,
  created_at timestamptz not null default now(),
  unique (repository_id, commit_sha, path)
);

-- Row-Level Security (RLS)
-- All writes are restricted to the backend service_role key (bypasses RLS).
-- Public reads are allowed ONLY for public repositories and their cached walkthroughs.
alter table public.repositories enable row level security;
alter table public.walkthroughs enable row level security;
alter table public.analysis_jobs enable row level security;
alter table public.repo_files enable row level security;

drop policy if exists "Public repositories are readable" on public.repositories;
create policy "Public repositories are readable"
  on public.repositories
  for select
  to anon, authenticated
  using (is_private = false);

drop policy if exists "Public walkthroughs are readable" on public.walkthroughs;
create policy "Public walkthroughs are readable"
  on public.walkthroughs
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.repositories r
      where r.id = walkthroughs.repository_id
        and r.is_private = false
    )
  );
