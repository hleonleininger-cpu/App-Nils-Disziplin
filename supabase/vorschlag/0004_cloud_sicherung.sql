-- VORSCHLAG, noch nicht eingespielt. Wird erst nach deinem Okay als Migration angelegt und angewendet.
--
-- Cloud-Sicherung: pro Nutzer und Tag ein vollständiger Stand (derselbe Inhalt wie die Sicherungsdatei).
-- Die App legt höchstens einen Stand pro Tag an und behält die letzten 7. Ältere löscht die App selbst.
-- Rein additiv: Keine bestehende Tabelle, Spalte oder Zeile wird verändert. Rückweg: "drop table public.backups;".
-- Das Supabase-Free-Projekt hat keine eigenen Backups, deshalb liegt der Stand in einer eigenen Tabelle.

create table if not exists public.backups (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,                       -- Tag der Sicherung (echte Uhr)
  data jsonb not null,                     -- {"app":"nils-disziplin","version":1,"data":{...}}
  keys integer not null default 0,         -- Anzahl Einträge, nur zur Anzeige
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.backups enable row level security;

-- Jeder sieht und ändert nur seine eigenen Zeilen. Ohne Login ist nichts lesbar.
create policy backups_select on public.backups for select to authenticated using (user_id = auth.uid());
create policy backups_insert on public.backups for insert to authenticated with check (user_id = auth.uid());
create policy backups_update on public.backups for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy backups_delete on public.backups for delete to authenticated using (user_id = auth.uid());
