-- Live-Abgleich: Änderungen an den Sync-Tabellen werden an angemeldete Geräte gemeldet.
-- Die App holt dann sofort nach (src/core/sync.js, startRealtime). Ohne diese Migration läuft der Abgleich weiter im Minutentakt.
-- Row Level Security gilt auch hier: Jedes Gerät sieht nur Änderungen der eigenen Zeilen.
do $$
declare t text;
begin
  foreach t in array array['settings','day_log','streak','books','topics','packs','excuses','homework','tasks']
  loop
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and to_regclass('public.' || t) is not null
       and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
