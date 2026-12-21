-- Protokoll der Schreibzugriffe von JARVIS (Edge Function jarvis-api). Ohne Inhalte: nur Aktion, Ergebnis, Fehlercode,
-- Wiederholungs-Schlüssel und die Antwort mit Ids und Zahlen. Nur die Service-Rolle greift zu (RLS ohne Policy).
create table if not exists public.jarvis_audit (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  aktion text not null,
  ok boolean not null,
  code text,
  schluessel text,
  antwort jsonb
);
create index if not exists jarvis_audit_schluessel on public.jarvis_audit (schluessel, created_at desc) where schluessel is not null;
alter table public.jarvis_audit enable row level security;
