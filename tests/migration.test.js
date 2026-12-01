import { describe, it, expect } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';

// Prüft die Migration gegen eine echte Postgres-Engine (mit Stubs für das Supabase-auth-Schema).
describe('SQL-Migration', () => {
  it('läuft durch, aktiviert RLS überall und trennt Nutzer', async () => {
    const db = new PGlite();
    await db.exec(`
      create schema auth;
      create table auth.users (id uuid primary key);
      create role authenticated; create role anon;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    `);
    await db.exec(fs.readFileSync(new URL('../supabase/migrations/0001_disziplin.sql', import.meta.url), 'utf8'));
    const rls = await db.query(`select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'`);
    expect(rls.rows.length).toBeGreaterThanOrEqual(12);
    for (const r of rls.rows) expect(r.relrowsecurity, r.relname).toBe(true);
    await db.exec(`grant usage on schema public, auth to authenticated; grant all on all tables in schema public to authenticated; grant select on auth.users to authenticated;`);
    const a = '11111111-1111-1111-1111-111111111111';
    const b = '22222222-2222-2222-2222-222222222222';
    await db.exec(`insert into auth.users values ('${a}'), ('${b}')`);
    await db.exec(`set role authenticated; set request.uid = '${a}';`);
    await db.exec(`insert into public.day_log (day, data) values ('2026-11-24', '{"v":{"water":500}}')`);
    expect((await db.query('select * from public.day_log')).rows).toHaveLength(1);
    await db.exec(`set request.uid = '${b}';`);
    expect((await db.query('select * from public.day_log')).rows).toHaveLength(0);
    await expect(db.exec(`insert into public.day_log (user_id, day, data) values ('${a}', '2026-11-25', '{}')`)).rejects.toThrow();
    // Einladung
    await db.exec(`reset role; insert into public.invites (code_hash) values (encode(sha256(convert_to('abc','UTF8')),'hex')); set role authenticated; set request.uid = '${b}';`);
    expect((await db.query(`select public.redeem_invite('abc') as ok`)).rows[0].ok).toBe(true);
    expect((await db.query(`select public.redeem_invite('abc') as ok`)).rows[0].ok).toBe(false);
    expect((await db.query(`select public.redeem_invite('falsch') as ok`)).rows[0].ok).toBe(false);
    expect((await db.query('select * from public.invites')).rows).toHaveLength(0); // Clients sehen keine Einladungen
  }, 60000);

  it('0003: Serverzeit, älterer Stand überschreibt nie, Zukunft wird gekappt, bestehende Daten bleiben', async () => {
    const db = new PGlite();
    await db.exec(`
      create schema auth;
      create table auth.users (id uuid primary key);
      create role authenticated; create role anon;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    `);
    await db.exec(fs.readFileSync(new URL('../supabase/migrations/0001_disziplin.sql', import.meta.url), 'utf8'));
    const a = '11111111-1111-1111-1111-111111111111';
    await db.exec(`insert into auth.users values ('${a}'); insert into public.day_log (user_id, day, data, updated_at) values ('${a}', '2026-11-30', '{"v":{"water":1000}}', '2026-11-30T20:00:00Z')`);
    await db.exec(fs.readFileSync(new URL('../supabase/migrations/0003_sync_serverzeit.sql', import.meta.url), 'utf8'));
    // bestehende Zeile: Daten und Gerätezeit unverändert, server_at gesetzt
    const old = (await db.query(`select data, updated_at, server_at from public.day_log`)).rows[0];
    expect(old.data.v.water).toBe(1000);
    expect(new Date(old.updated_at).toISOString()).toBe('2026-11-30T20:00:00.000Z');
    expect(old.server_at).toBeTruthy();
    await db.exec(`grant usage on schema public, auth to authenticated; grant all on all tables in schema public to authenticated; grant execute on all functions in schema public to authenticated; set role authenticated; set request.uid = '${a}';`);
    // neuerer Stand gewinnt, server_at rückt vor
    await db.exec(`insert into public.day_log (day, data, updated_at) values ('2026-11-30', '{"v":{"water":2000}}', '2026-11-30T21:00:00Z') on conflict (user_id, day) do update set data = excluded.data, updated_at = excluded.updated_at`);
    const r1 = (await db.query(`select data, server_at from public.day_log`)).rows[0];
    expect(r1.data.v.water).toBe(2000);
    expect(new Date(r1.server_at).getTime()).toBeGreaterThan(new Date(old.server_at).getTime() - 1);
    // älterer Stand wird ignoriert, ohne Fehler
    await db.exec(`insert into public.day_log (day, data, updated_at) values ('2026-11-30', '{"v":{"water":5}}', '2026-11-30T10:00:00Z') on conflict (user_id, day) do update set data = excluded.data, updated_at = excluded.updated_at`);
    expect((await db.query(`select data from public.day_log`)).rows[0].data.v.water).toBe(2000);
    // Zeitstempel aus der Zukunft wird gekappt
    await db.exec(`insert into public.day_log (day, data, updated_at) values ('2026-12-02', '{"v":{}}', now() + interval '2 days')`);
    const fut = (await db.query(`select updated_at from public.day_log where day = '2026-12-02'`)).rows[0];
    expect(new Date(fut.updated_at).getTime()).toBeLessThan(Date.now() + 10 * 60000);
    // server_now() für angemeldete Nutzer, nicht für anon
    expect((await db.query(`select public.server_now() as t`)).rows[0].t).toBeTruthy();
    await db.exec(`reset role; set role anon;`);
    await expect(db.query(`select public.server_now()`)).rejects.toThrow();
    // RLS bleibt aktiv
    await db.exec(`reset role`);
    const rls = await db.query(`select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'`);
    for (const r of rls.rows) expect(r.relrowsecurity, r.relname).toBe(true);
  }, 60000);
});
