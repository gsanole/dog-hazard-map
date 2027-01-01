-- Pins and behavior logs, mirroring the phone's SQLite tables.
-- Times are milliseconds since the epoch, the same as on the phone,
-- so last-write-wins compares like with like.
-- Every row belongs to one user, and row-level security keeps it that way.

create table public.pins (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id text not null check (category_id in ('found', 'hazard')),
  option_id text not null,
  latitude double precision not null,
  longitude double precision not null,
  accuracy_m double precision,
  approximate boolean not null,
  created_at bigint not null,
  updated_at bigint not null,
  expires_at bigint,
  state text not null check (state in ('live', 'ghost', 'cleared')),
  ghost_strength integer,
  last_ghost_pass_at bigint,
  aggression_level real,
  deleted boolean not null default false
);

create table public.behavior_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  option_id text not null,
  latitude double precision not null,
  longitude double precision not null,
  accuracy_m double precision,
  approximate boolean not null,
  created_at bigint not null,
  updated_at bigint not null,
  deleted boolean not null default false
);

-- Pulls ask for "everything of mine changed since X".
create index pins_user_updated on public.pins (user_id, updated_at);
create index behavior_logs_user_updated on public.behavior_logs (user_id, updated_at);

alter table public.pins enable row level security;
alter table public.behavior_logs enable row level security;

-- Only the owner can read, add, change or remove their rows.
create policy "Own pins only" on public.pins
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Own behavior logs only" on public.behavior_logs
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
