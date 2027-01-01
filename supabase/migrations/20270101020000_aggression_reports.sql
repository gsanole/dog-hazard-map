-- Aggression levels: when the last counted report came in (one per day counts),
-- and where the 0.5-per-2-weeks decay counts from.
alter table public.pins add column if not exists last_report_at bigint;
alter table public.pins add column if not exists aggression_decay_from bigint;
