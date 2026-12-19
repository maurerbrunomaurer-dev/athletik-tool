# Athletik-Tool

@AGENTS.md

## Ziel
Web-App für meine Arbeit als Athletiktrainer (Mac, iPad, iPhone, Sync über Supabase). Spezifikation: `~/Desktop/Claude Projekte/Übungsbibliothek/SPEC.md`.
Design, Farben, Schriften, Layout und Bedienung **exakt** wie im Prototyp `~/Desktop/Claude Projekte/Übungsbibliothek/index.html` (CSS liegt 1:1 in `app/globals.css`).

## Stand
- Phase 1 (Übungsbibliothek) und Trainingsplanung (Einheiten, Strukturvorlagen, Programme, PDF) sind gebaut und live.
- Datenmodell für Phase 2–5 ist schon angelegt (Tabellen leer, Zugriff nur für Admins).

## Entscheidungen
- Reihenfolge: Drag & Drop (Griff ⋮⋮) **und** ↑/↓-Pfeile
- Übung in Plänen verwendet → Löschen gesperrt (Fremdschlüssel `restrict`), Archivieren anbieten
- Login per Mail-Link + Code, nur bestehende Nutzer; erster Nutzer = Admin
- Videos werden selbst hochgeladen (Storage-Bucket `media`, privat, max. 50 MB)
- Planung: ungespeicherte Änderungen liegen als Entwurf im Browser (`lib/draft.ts`, nur auf diesem Gerät); Zurückwischen fragt nach, statt die Seite zu verlassen
- Verknüpfungen: `exercise_links` speichert „A → B progression“; B zeigt dadurch automatisch „Regression: A“
- Tags/Kategorien sind Daten in der DB, Sichtbarkeit pro Kategorie in `tag_group_categories` (keine Zeile = überall)

## Arbeitsweise
- Oberfläche komplett auf Deutsch
- Einfacher, gut lesbarer Code mit kurzen deutschen Kommentaren (ich lerne damit)
- Geheimnisse nur in `.env.local`, niemals committen
- Schema-Änderungen als neue Datei in `supabase/migrations/` (im Supabase SQL Editor ausführen)
- Diktierte Übungen: als JSON nach `scripts/` schreiben, mit `npm run import` erst Probelauf zeigen, nach meinem Okay `--anlegen`
