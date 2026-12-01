-- Sync zwischen Geräten: Serverzeit statt Geräteuhr.
--
-- Problem: Beim Zusammenführen entscheidet der Zeitstempel der Geräteuhr (Last-Write-Wins). Ein Gerät mit
-- falsch gehender Uhr kann neuere Daten überschreiben, und der Abruf "seit dem letzten Mal" verlässt sich auf
-- diese Uhr.
--
-- Lösung:
--  1. server_at: Jede Zeile bekommt beim Schreiben die Serverzeit. Geräte holen "alles seit server_at", seitenweise.
--  2. Der Zeitstempel updated_at (vom Gerät) wird nie aus der Zukunft akzeptiert (Uhr geht vor).
--  3. Ein älterer Stand überschreibt einen neueren nie (Uhr geht nach, verspäteter Upload). Die Zeile wird dann
--     einfach nicht verändert.
--  4. server_now(): Die App fragt die Serverzeit ab und rechnet damit ihre eigene Uhr-Abweichung aus.
--
-- Rückwärtskompatibel: Bestehende Zeilen behalten alle Daten. Sie bekommen server_at = Zeitpunkt dieser Migration,
-- die Geräte holen dadurch einmal alles neu (ohne etwas zu überschreiben, der jeweils neuere Stand gewinnt).
-- Kein Löschen, kein Ändern von Nutzerdaten.

create or replace function public.sync_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.updated_at is null or new.updated_at > now() + interval '5 minutes' then
    new.updated_at := now();
  end if;
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null; -- älterer Stand: Zeile bleibt unverändert
  end if;
  new.server_at := clock_timestamp();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['settings','day_log','streak','books','topics','packs','excuses','homework','tasks']
  loop
    execute format('alter table public.%I add column if not exists server_at timestamptz not null default clock_timestamp()', t);
    execute format('create index if not exists %I on public.%I (user_id, server_at)', t || '_server_at_idx', t);
    execute format('drop trigger if exists sync_guard on public.%I', t);
    execute format('create trigger sync_guard before insert or update on public.%I for each row execute function public.sync_guard()', t);
  end loop;
end $$;

create or replace function public.server_now()
returns timestamptz
language sql
stable
set search_path = public
as $$ select clock_timestamp() $$;

revoke all on function public.server_now() from public, anon;
grant execute on function public.server_now() to authenticated;
revoke all on function public.sync_guard() from public, anon, authenticated;
