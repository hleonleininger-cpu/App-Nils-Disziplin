-- Lesender Zugang für JARVIS (Edge Function jarvis-heute, verify_jwt = false).
-- Das Geheimnis liegt wie cron_secret nur in public.push_config (für Clients unlesbar).
insert into public.push_config (key, value)
values ('jarvis_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;
