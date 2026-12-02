-- ============================================================
-- AI Travel Planner – schema Supabase (PostgreSQL)
-- Esegui questo file nel SQL Editor del tuo progetto Supabase.
-- ============================================================

create table if not exists public.trips (
  id          uuid primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null,
  start_date  date not null,
  end_date    date not null,
  -- Documento completo del viaggio (città, luoghi salvati, itinerario, preferiti…)
  data        jsonb not null,
  updated_at  timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  constraint trips_dates_ok check (end_date >= start_date)
);

create index if not exists trips_user_idx on public.trips (user_id, start_date desc);

-- Row Level Security: ogni utente vede e modifica SOLO i propri viaggi.
alter table public.trips enable row level security;

drop policy if exists "trips_select_own" on public.trips;
drop policy if exists "trips_insert_own" on public.trips;
drop policy if exists "trips_update_own" on public.trips;
drop policy if exists "trips_delete_own" on public.trips;

create policy "trips_select_own" on public.trips for select using (auth.uid() = user_id);
create policy "trips_insert_own" on public.trips for insert with check (auth.uid() = user_id);
create policy "trips_update_own" on public.trips for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "trips_delete_own" on public.trips for delete using (auth.uid() = user_id);

-- Mantiene updated_at coerente lato server
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = coalesce(new.updated_at, now());
  return new;
end $$;

drop trigger if exists trips_touch on public.trips;
create trigger trips_touch before insert or update on public.trips
  for each row execute function public.touch_updated_at();
