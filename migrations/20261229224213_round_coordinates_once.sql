-- A numeric(5,2) column rounds before the trigger sees the value, so the grid
-- rounding happened twice. Keep full precision until the trigger rounds it.
alter table public.reports
  alter column lat type numeric,
  alter column lng type numeric;
