-- Problem reports from the app, e.g. a photo the server keeps refusing.
-- The app can add rows; only you can read them (from the dashboard).
create table if not exists public.client_problems (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  kind text not null,
  detail text,
  app_version text
);

create index if not exists client_problems_created_at_idx on public.client_problems (created_at desc);

alter table public.client_problems enable row level security;

-- Insert only, and only as yourself. No select policy, so the app can't read reports back.
create policy "Users can report problems"
  on public.client_problems
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);
