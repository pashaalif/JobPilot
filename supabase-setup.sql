-- JobPilot v0.7 Supabase sync setup
-- Run this whole script in Supabase Dashboard > SQL Editor.
-- It stores one JSON payload per authenticated user. Row Level Security means
-- each signed-in user can read/write only their own row.

create table if not exists public.jobpilot_sync (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.jobpilot_sync enable row level security;

drop policy if exists "Users can read their own JobPilot sync row" on public.jobpilot_sync;
create policy "Users can read their own JobPilot sync row"
  on public.jobpilot_sync for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own JobPilot sync row" on public.jobpilot_sync;
create policy "Users can insert their own JobPilot sync row"
  on public.jobpilot_sync for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own JobPilot sync row" on public.jobpilot_sync;
create policy "Users can update their own JobPilot sync row"
  on public.jobpilot_sync for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update on public.jobpilot_sync to authenticated;
