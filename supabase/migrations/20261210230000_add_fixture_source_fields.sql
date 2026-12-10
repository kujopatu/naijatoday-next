alter table public.fixtures
  add column if not exists source_fixture_id text,
  add column if not exists kickoff_at timestamptz;

create unique index if not exists fixtures_source_fixture_id_uidx
  on public.fixtures (source_fixture_id);

create index if not exists fixtures_active_kickoff_at_idx
  on public.fixtures (active, kickoff_at);
