-- Sprint B: Human-first story payload on cached walkthroughs
alter table public.walkthroughs
  add column if not exists story jsonb;
