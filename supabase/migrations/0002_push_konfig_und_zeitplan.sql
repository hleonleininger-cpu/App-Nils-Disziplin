-- Push ohne manuell gesetzte Geheimnisse. Bereits auf dem Projekt eingespielt (siehe README).
-- Erwartet die Edge Function supabase/functions/send-reminders (verify_jwt = false).
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Serverseitige Konfiguration (VAPID-Schlüssel, Zeitplan-Geheimnis). RLS ohne Policy: Clients haben keinen Zugriff.
create table if not exists public.push_config (
  key text primary key,
  value text not null,
  created_at timestamptz not null default now()
);
alter table public.push_config enable row level security;
revoke all on public.push_config from anon, authenticated;

insert into public.push_config (key, value)
values ('cron_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;

-- Jede Minute die Edge Function aufrufen. Das Geheimnis wird zur Laufzeit aus der Tabelle gelesen.
select cron.unschedule(jobid) from cron.job where jobname = 'send-reminders';
select cron.schedule(
  'send-reminders',
  '* * * * *',
  $cron$
  select net.http_post(
    url := 'https://hjlkaclimldsofvsevzd.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value from public.push_config where key = 'cron_secret')),
    body := '{}'::jsonb
  );
  $cron$
);
