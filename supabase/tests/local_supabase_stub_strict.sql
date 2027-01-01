-- TIK vietiniam testavimui. Griežtas variantas: kaip nauji Supabase projektai, kurie naujų lentelių
-- ir funkcijų automatiškai neatveria anon/authenticated rolėms.
create extension if not exists pgcrypto;
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key default gen_random_uuid(), email text, is_anonymous boolean not null default false, created_at timestamptz default now());
create or replace function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
grant usage on schema public, auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
-- Funkcijos lieka vykdomos (PUBLIC), kaip patikrinta tikrame projekte; lentelėms teisių automatiškai nėra.
