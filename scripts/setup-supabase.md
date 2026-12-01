# Supabase: Stand der Einrichtung

Projekt `hjlkaclimldsofvsevzd`. Alles Nötige ist eingerichtet:

| Was | Wie | Wo |
|---|---|---|
| Tabellen mit RLS | Migration 0001 | `supabase/migrations/0001_disziplin.sql` |
| Push-Konfiguration und Zeitplan | Migration 0002 | `supabase/migrations/0002_push_konfig_und_zeitplan.sql` |
| Push-Funktion | Edge Function, `verify_jwt = false` | `supabase/functions/send-reminders/index.ts` |
| Umgebungsvariablen | Vercel und `.env` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` |

Es gibt keine Schlüssel, die du setzen oder kennen musst. VAPID-Schlüssel und das Zeitplan-Geheimnis erzeugt das System selbst und speichert sie in `public.push_config`, für Clients gesperrt.

## Neu aufsetzen (falls du ein neues Projekt anlegst)
1. Migration 0001 und 0002 im SQL Editor ausführen. In 0002 steht die Projekt-URL, bei einem neuen Projekt anpassen.
2. Edge Function deployen: `supabase functions deploy send-reminders --no-verify-jwt`.
3. Umgebungsvariablen in Vercel und `.env` setzen.
4. Authentication: *Confirm email* aus, *Site URL* auf die App-Adresse.

## Einladungen (Grundlage, noch nicht erzwungen)
Einen Einladungscode anlegen (SQL Editor):
```sql
insert into public.invites (code_hash) values (encode(sha256(convert_to('MEIN-CODE', 'UTF8')), 'hex'));
```
Die App löst den Code beim Registrieren ein, wenn die Adresse `?invite=MEIN-CODE` enthält. Erzwungen wird er erst, wenn die offene Registrierung abgeschaltet ist und die Registrierung über eine Edge Function mit Service-Key läuft.

## Prüfen
- Zeitplan läuft: `select status from cron.job_run_details order by start_time desc limit 5;`
- Antworten der Funktion: `select status_code, left(content::text, 80) from net._http_response order by created desc limit 5;`
- Ohne Login nichts lesbar: `curl "<URL>/rest/v1/day_log?select=*" -H "apikey: <publishable key>"` liefert `[]`.
