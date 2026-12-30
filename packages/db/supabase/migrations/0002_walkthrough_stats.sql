-- Add persisted repository file statistics to cached walkthroughs
alter table public.walkthroughs
  add column if not exists total_files_count integer not null default 0,
  add column if not exists analyzed_files_count integer not null default 0;
