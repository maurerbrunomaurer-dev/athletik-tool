-- Freigaben für die App
-- Neue Supabase-Projekte geben Tabellen nicht mehr automatisch frei.
-- Wer was genau sehen/ändern darf, regeln weiterhin die Zugriffsregeln (Row Level Security) aus dem Schema.
--   authenticated = eingeloggte Nutzer (die App im Browser)
--   service_role  = Secret Key (nur das Import-Skript)
-- Nicht eingeloggte Besucher (anon) bekommen bewusst keinen Zugriff.

grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;

-- Gilt auch für Tabellen und Funktionen, die später dazukommen (Phase 2–5)
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant execute on functions to authenticated, service_role;
