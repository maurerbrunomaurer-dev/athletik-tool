# Athletik-Tool – Übungsbibliothek

Web-App für Athletiktraining: Übungsbibliothek (Phase 1), später Trainingsplanung, Tests und Kunden-Zugang.
Gesamtvision: `~/Desktop/Claude Projekte/Übungsbibliothek/SPEC.md`, Design-Vorlage: `index.html` im selben Ordner.

## Einrichten (einmalig)

1. **Supabase-Projekt anlegen** – supabase.com → *New project*, Name `athletik-tool`, Region *Frankfurt (eu-central-1)*.
2. **Datenbank anlegen** – *SQL Editor* → Inhalt von `supabase/migrations/20261202120000_schema.sql` einfügen → *Run*.
   Danach dasselbe mit `supabase/migrations/20261202120100_seed.sql` (Startdaten)
   und `supabase/migrations/20261202120200_grants.sql` (Freigaben für die App).
3. **Dich als Nutzer anlegen** – *Authentication → Users → Add user → Create new user*, deine E-Mail, „Auto Confirm User“ an.
   Der erste Nutzer wird automatisch Admin.
4. **Login-Adressen** – *Authentication → URL Configuration*:
   - Site URL: `http://localhost:3001` (später die Vercel-Adresse)
   - Redirect URLs: `http://localhost:3001/auth/callback` (später zusätzlich `https://…vercel.app/auth/callback`)
5. **Code in der Login-Mail** (optional, braucht eigenes SMTP) – *Authentication → Emails → Magic Link*: im Text
   `{{ .Token }}` ergänzen. Ohne SMTP kommt nur der Login-Link, das reicht am Mac.
6. **Schlüssel eintragen** – *Project Settings → API Keys* und *Data API*: Werte in `.env.local` eintragen
   (Vorlage: `.env.example`). Der **Secret key** ist nur für das Import-Skript und darf nie in den Browser.

## Starten

```bash
npm install
npm run dev -- --port 3001
```

## Übungen importieren (Diktat)

```bash
npm run import -- scripts/uebungen.json             # Probelauf mit Übersicht
npm run import -- scripts/uebungen.json --anlegen   # wirklich speichern
```

Optionen: `--neue-werte` legt unbekannte Tag-Werte an, `--ersetzen` überschreibt Übungen mit gleichem Namen.
Aufbau der Datei: `scripts/beispiel-import.json`.

## Aufbau

- `app/` – Seiten (Bibliothek `/`, Tags verwalten `/tags`, Trainingsplanung `/planung` = kommt bald, Login)
- `components/` – Bibliothek, Detail, Bearbeiten, Tag-Verwaltung, Drag-&-Drop-Liste
- `lib/data.tsx` – lädt alle Daten und hält sie per Realtime aktuell
- `lib/api.ts` – alle Schreib-Aktionen
- `lib/ui.tsx` – Filter, Seitenblatt, Dialoge, Hinweise
- `supabase/migrations/` – Datenmodell inkl. vorbereiteter Tabellen für Phase 2–5
- `scripts/import.mjs` – Import für diktierte Übungen
