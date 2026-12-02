-- Athletik-Tool: komplettes Datenmodell (Phase 1 wird genutzt, Phase 2–5 ist schon vorbereitet)
-- Ausführen: Inhalt in Supabase → SQL Editor einfügen und auf "Run" klicken.
-- Danach 20261202120100_seed.sql ausführen (Startdaten).

-- ═════════════════════════════════════════════
-- Nutzer und Rollen
-- ═════════════════════════════════════════════
-- admin       = Athletiktrainer (darf alles)
-- club_coach  = Vereinstrainer (später: nur lesen, nur eigene Teams) – Phase 5
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  role         text not null default 'club_coach' check (role in ('admin', 'club_coach')),
  display_name text,
  club_id      uuid,               -- Verknüpfung zu clubs, siehe unten (Phase 5)
  created_at   timestamptz not null default now()
);

-- Jeder neue Login bekommt automatisch ein Profil.
-- Der allererste Nutzer wird Admin, alle späteren sind erst einmal Vereinstrainer.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, role)
  values (
    new.id,
    case when exists (select 1 from public.profiles where role = 'admin') then 'club_coach' else 'admin' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Falls du schon angelegt bist, bevor das Skript lief: Profil nachtragen
insert into public.profiles (id, role)
select u.id, case when row_number() over (order by u.created_at) = 1 then 'admin' else 'club_coach' end
from auth.users u
where not exists (select 1 from public.profiles)
on conflict (id) do nothing;

-- Hilfsfunktion für die Zugriffsregeln: Ist der eingeloggte Nutzer Admin?
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- ═════════════════════════════════════════════
-- Kategorien und Unterkategorien
-- ═════════════════════════════════════════════
create table if not exists public.categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 80),
  position   integer not null default 0,
  archived   boolean not null default false,
  -- Organisationsfelder (Spielerzahl, Feldgröße …) bei dieser Kategorie zeigen?
  show_org   boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.subcategories (
  id          uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  position    integer not null default 0,
  archived    boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ═════════════════════════════════════════════
-- Tag-Gruppen und Tag-Werte (Daten, nicht im Code)
-- ═════════════════════════════════════════════
create table if not exists public.tag_groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 80),
  multi      boolean not null default true,   -- Mehrfach- oder Einfachauswahl
  position   integer not null default 0,
  archived   boolean not null default false,
  created_at timestamptz not null default now()
);

-- Bei welchen Kategorien wird die Gruppe angezeigt? Keine Zeile = überall.
create table if not exists public.tag_group_categories (
  tag_group_id uuid not null references public.tag_groups (id) on delete cascade,
  category_id  uuid not null references public.categories (id) on delete cascade,
  primary key (tag_group_id, category_id)
);

create table if not exists public.tag_values (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.tag_groups (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  position   integer not null default 0,
  archived   boolean not null default false,
  created_at timestamptz not null default now()
);

-- ═════════════════════════════════════════════
-- Übungen
-- ═════════════════════════════════════════════
create table if not exists public.exercises (
  id             uuid primary key default gen_random_uuid(),
  kind           text not null default 'exercise' check (kind in ('exercise', 'test')), -- 'test' ab Phase 4
  name           text not null check (char_length(name) between 1 and 160),
  synonyms       text not null default '',
  short          text not null default '',
  category_id    uuid references public.categories (id) on delete restrict,
  subcategory_id uuid references public.subcategories (id) on delete set null,
  archived       boolean not null default false,

  -- Coaching-Inhalte (für Kunden sichtbar)
  why            text not null default '',
  steps          text[] not null default '{}',
  cues           text[] not null default '{}',
  errors         text[] not null default '{}',
  safety         text not null default '',

  -- Interne Felder (Kunden sehen sie nie)
  notes          text not null default '',

  -- Organisation
  players_min    integer,
  players_max    integer,
  social         text check (social in ('einzeln', 'Partner', 'Kleingruppe', 'Team')),
  field_length   numeric,
  field_width    numeric,
  duration_min   integer,
  material       text not null default '',
  intensity      text check (intensity in ('niedrig', 'mittel', 'hoch')),
  age_from       integer,          -- z. B. 9 für U9
  age_to         integer,

  -- Standard-Dosierung
  dose_unit      text check (dose_unit in ('Wiederholungen', 'Kontakte', 'Distanz', 'Zeit')),
  dose_sets      text not null default '',
  dose_amount    text not null default '',
  dose_rest      text not null default '',

  video_url      text not null default '',  -- alternativ zum hochgeladenen Video
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Tags einer Übung (Verweis per ID → Umbenennen wirkt überall)
create table if not exists public.exercise_tags (
  exercise_id  uuid not null references public.exercises (id) on delete cascade,
  tag_value_id uuid not null references public.tag_values (id) on delete restrict,
  primary key (exercise_id, tag_value_id)
);

-- Bilder und Video (Dateien liegen im Storage-Bucket "media")
create table if not exists public.exercise_media (
  id           uuid primary key default gen_random_uuid(),
  exercise_id  uuid not null references public.exercises (id) on delete cascade,
  kind         text not null check (kind in ('start', 'end', 'video')),
  storage_path text not null,
  created_at   timestamptz not null default now(),
  unique (exercise_id, kind)
);

-- Verknüpfungen: "A → B progression" heißt B ist schwerer als A.
-- B zeigt dadurch automatisch "Regression: A". Varianten gelten in beide Richtungen.
create table if not exists public.exercise_links (
  from_id uuid not null references public.exercises (id) on delete cascade,
  to_id   uuid not null references public.exercises (id) on delete cascade,
  kind    text not null check (kind in ('progression', 'variant')),
  primary key (from_id, to_id, kind),
  check (from_id <> to_id)
);

-- Favoriten pro Nutzer
create table if not exists public.favorites (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  primary key (user_id, exercise_id)
);

-- Sammlungen (z. B. "Beste Warm-up Games")
create table if not exists public.collections (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 80),
  position   integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.collection_exercises (
  collection_id uuid not null references public.collections (id) on delete cascade,
  exercise_id   uuid not null references public.exercises (id) on delete cascade,
  primary key (collection_id, exercise_id)
);

-- ═════════════════════════════════════════════
-- Phase 2–3: Vereine, Teams, Einheiten, Programme (noch ungenutzt)
-- ═════════════════════════════════════════════
create table if not exists public.clubs (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  contact    text not null default '',
  created_at timestamptz not null default now()
);

do $$ begin
  alter table public.profiles add constraint profiles_club_fk
    foreign key (club_id) references public.clubs (id) on delete set null;
exception when duplicate_object then null; end $$;

create table if not exists public.teams (
  id             uuid primary key default gen_random_uuid(),
  club_id        uuid references public.clubs (id) on delete cascade,
  name           text not null,             -- z. B. Fußball U14
  sport          text not null default '',
  age_group      text not null default '',
  player_count   integer,
  training_days  smallint[] not null default '{}',  -- 0 = Montag … 6 = Sonntag
  created_at     timestamptz not null default now()
);

-- Einheit, Einheiten-Vorlage oder Strukturvorlage
create table if not exists public.sessions (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null default 'session' check (kind in ('session', 'template', 'structure')),
  name         text not null,
  team_id      uuid references public.teams (id) on delete set null,
  date         date,
  start_time   time,
  duration_min integer,
  location     text not null default '',
  notes        text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.session_sections (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references public.sessions (id) on delete cascade,
  name        text not null,
  minutes     integer not null default 0,
  category_id uuid references public.categories (id) on delete set null,  -- Farbe & Filter
  position    integer not null default 0,
  placeholder jsonb             -- gespeicherte Filter, z. B. {"cat":…,"tags":[…]}
);

-- Übungseintrag: verweist auf die Übung, kopiert sie nicht.
-- "restrict": Eine verwendete Übung kann nicht gelöscht werden, nur archiviert.
create table if not exists public.session_items (
  id          uuid primary key default gen_random_uuid(),
  section_id  uuid not null references public.session_sections (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  position    integer not null default 0,
  sets        text not null default '',
  amount      text not null default '',
  unit        text not null default '',
  rest        text not null default '',
  intensity   text not null default '',
  note        text not null default ''
);

create table if not exists public.programs (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  goal       text not null default '',
  team_id    uuid references public.teams (id) on delete set null,
  start_date date,                            -- leer = Vorlage ohne Datum
  status     text not null default 'draft' check (status in ('draft', 'published')),
  notes      text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.program_blocks (
  id         uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs (id) on delete cascade,
  name       text not null,
  goal       text not null default '',
  week_from  integer not null default 1,
  week_to    integer not null default 1,
  position   integer not null default 0
);

-- Wochenmuster: an welchem Wochentag welche Einheit (verknüpft, nicht kopiert)
create table if not exists public.block_slots (
  id         uuid primary key default gen_random_uuid(),
  block_id   uuid not null references public.program_blocks (id) on delete cascade,
  weekday    smallint not null check (weekday between 0 and 6),
  session_id uuid not null references public.sessions (id) on delete cascade
);

create table if not exists public.program_weeks (
  program_id uuid not null references public.programs (id) on delete cascade,
  week_no    integer not null,
  goals      text not null default '',
  focus      text not null default '',
  notes      text not null default '',
  primary key (program_id, week_no)
);

create table if not exists public.program_pauses (
  program_id    uuid not null references public.programs (id) on delete cascade,
  calendar_week integer not null,   -- relative Kalenderwoche ab Start
  primary key (program_id, calendar_week)
);

-- Durchführung (Ist) pro Tag – getrennt vom Plan (Soll)
create table if not exists public.session_occurrences (
  id           uuid primary key default gen_random_uuid(),
  program_id   uuid references public.programs (id) on delete cascade,
  slot_id      uuid references public.block_slots (id) on delete set null,
  session_id   uuid references public.sessions (id) on delete set null,
  week_no      integer,
  date         date,
  status       text not null default 'planned' check (status in ('planned', 'done', 'adjusted', 'cancelled')),
  note         text not null default '',
  participants integer,
  srpe         smallint check (srpe between 0 and 10),
  feedback     text not null default ''
);

-- Spiele, Turniere, Ferien, Platzsperrung (für MD-Abstand)
create table if not exists public.events (
  id      uuid primary key default gen_random_uuid(),
  team_id uuid references public.teams (id) on delete cascade,
  kind    text not null check (kind in ('match', 'tournament', 'holiday', 'closure')),
  title   text not null default '',
  date    date not null,
  date_to date
);

-- ═════════════════════════════════════════════
-- Phase 4: Tests & Diagnostik (noch ungenutzt)
-- ═════════════════════════════════════════════
create table if not exists public.test_meta (
  exercise_id      uuid primary key references public.exercises (id) on delete cascade,
  unit             text not null,                 -- s, cm …
  higher_is_better boolean not null default false
);

-- Spieler nur als Kürzel/Nummer (Datenschutz)
create table if not exists public.players (
  id      uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  code    text not null
);

create table if not exists public.test_results (
  id          uuid primary key default gen_random_uuid(),
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  player_id   uuid not null references public.players (id) on delete cascade,
  date        date not null,
  value       numeric not null
);

-- ═════════════════════════════════════════════
-- Phase 5: Zugriff der Vereinstrainer (noch ungenutzt)
-- ═════════════════════════════════════════════
create table if not exists public.team_access (
  user_id uuid not null references auth.users (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  primary key (user_id, team_id)
);

-- ═════════════════════════════════════════════
-- Zugriffsregeln (Row Level Security)
-- Vorerst: Admins dürfen alles, alle anderen nichts.
-- Lese-Regeln für Vereinstrainer kommen in Phase 5 dazu.
-- ═════════════════════════════════════════════
do $$
declare t text;
begin
  foreach t in array array[
    'categories','subcategories','tag_groups','tag_group_categories','tag_values',
    'exercises','exercise_tags','exercise_media','exercise_links','collections','collection_exercises',
    'clubs','teams','sessions','session_sections','session_items','programs','program_blocks',
    'block_slots','program_weeks','program_pauses','session_occurrences','events',
    'test_meta','players','test_results','team_access'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "Admins dürfen alles" on public.%I', t);
    execute format('create policy "Admins dürfen alles" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- Profile: jeder sieht sein eigenes, Admins sehen alle
alter table public.profiles enable row level security;
drop policy if exists "Eigenes Profil lesen" on public.profiles;
create policy "Eigenes Profil lesen" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());

-- Favoriten: jeder nur seine eigenen
alter table public.favorites enable row level security;
drop policy if exists "Eigene Favoriten" on public.favorites;
create policy "Eigene Favoriten" on public.favorites for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ═════════════════════════════════════════════
-- Funktionen, die mehrere Schritte auf einmal erledigen
-- (alles oder nichts – nie halb gespeichert)
-- ═════════════════════════════════════════════

-- Übung speichern: Grunddaten, Tags, Verknüpfungen und Medien in einem Rutsch.
create or replace function public.save_exercise(p jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  ex_id uuid := (p->>'id')::uuid;
begin
  if not public.is_admin() then raise exception 'Keine Berechtigung'; end if;

  insert into public.exercises as e (
    id, name, synonyms, short, category_id, subcategory_id, archived,
    why, steps, cues, errors, safety, notes,
    players_min, players_max, social, field_length, field_width, duration_min, material,
    intensity, age_from, age_to, dose_unit, dose_sets, dose_amount, dose_rest, video_url, updated_at
  ) values (
    ex_id, p->>'name', coalesce(p->>'synonyms',''), coalesce(p->>'short',''),
    nullif(p->>'category_id','')::uuid, nullif(p->>'subcategory_id','')::uuid, coalesce((p->>'archived')::boolean, false),
    coalesce(p->>'why',''),
    coalesce(array(select jsonb_array_elements_text(p->'steps')), '{}'),
    coalesce(array(select jsonb_array_elements_text(p->'cues')), '{}'),
    coalesce(array(select jsonb_array_elements_text(p->'errors')), '{}'),
    coalesce(p->>'safety',''), coalesce(p->>'notes',''),
    nullif(p->>'players_min','')::integer, nullif(p->>'players_max','')::integer, nullif(p->>'social',''),
    nullif(p->>'field_length','')::numeric, nullif(p->>'field_width','')::numeric, nullif(p->>'duration_min','')::integer,
    coalesce(p->>'material',''), nullif(p->>'intensity',''),
    nullif(p->>'age_from','')::integer, nullif(p->>'age_to','')::integer,
    nullif(p->>'dose_unit',''), coalesce(p->>'dose_sets',''), coalesce(p->>'dose_amount',''), coalesce(p->>'dose_rest',''),
    coalesce(p->>'video_url',''), now()
  )
  on conflict (id) do update set
    name = excluded.name, synonyms = excluded.synonyms, short = excluded.short,
    category_id = excluded.category_id, subcategory_id = excluded.subcategory_id, archived = excluded.archived,
    why = excluded.why, steps = excluded.steps, cues = excluded.cues, errors = excluded.errors,
    safety = excluded.safety, notes = excluded.notes,
    players_min = excluded.players_min, players_max = excluded.players_max, social = excluded.social,
    field_length = excluded.field_length, field_width = excluded.field_width, duration_min = excluded.duration_min,
    material = excluded.material, intensity = excluded.intensity, age_from = excluded.age_from, age_to = excluded.age_to,
    dose_unit = excluded.dose_unit, dose_sets = excluded.dose_sets, dose_amount = excluded.dose_amount,
    dose_rest = excluded.dose_rest, video_url = excluded.video_url, updated_at = now();

  -- Tags: alle ersetzen
  if p ? 'tag_ids' then
    delete from public.exercise_tags where exercise_id = ex_id;
    insert into public.exercise_tags (exercise_id, tag_value_id)
    select distinct ex_id, v::uuid from jsonb_array_elements_text(p->'tag_ids') v;
  end if;

  -- Verknüpfungen: alle Links dieser Übung ersetzen
  if p ? 'progressions' then
    delete from public.exercise_links where kind = 'progression' and (from_id = ex_id or to_id = ex_id);
    -- Progression: diese Übung → schwerere Übung
    insert into public.exercise_links (from_id, to_id, kind)
    select distinct ex_id, v::uuid, 'progression' from jsonb_array_elements_text(p->'progressions') v where v::uuid <> ex_id
    on conflict do nothing;
    -- Regression: leichtere Übung → diese Übung
    insert into public.exercise_links (from_id, to_id, kind)
    select distinct v::uuid, ex_id, 'progression' from jsonb_array_elements_text(p->'regressions') v where v::uuid <> ex_id
    on conflict do nothing;
  end if;
  if p ? 'variants' then
    delete from public.exercise_links where kind = 'variant' and (from_id = ex_id or to_id = ex_id);
    insert into public.exercise_links (from_id, to_id, kind)
    select distinct ex_id, v::uuid, 'variant' from jsonb_array_elements_text(p->'variants') v where v::uuid <> ex_id
    on conflict do nothing;
  end if;

  -- Medien: {"start": "pfad", "end": "pfad", "video": "pfad"}
  if p ? 'media' then
    delete from public.exercise_media where exercise_id = ex_id;
    insert into public.exercise_media (exercise_id, kind, storage_path)
    select ex_id, m.key, m.value from jsonb_each_text(p->'media') m
    where m.key in ('start','end','video') and coalesce(m.value,'') <> '';
  end if;

  return ex_id;
end $$;

-- Zwei Tag-Werte zusammenführen: alle Übungen werden umgehängt, der alte Wert verschwindet.
create or replace function public.merge_tag_value(source uuid, target uuid)
returns integer language plpgsql security invoker set search_path = '' as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'Keine Berechtigung'; end if;
  select count(*) into n from public.exercise_tags where tag_value_id = source;
  insert into public.exercise_tags (exercise_id, tag_value_id)
    select exercise_id, target from public.exercise_tags where tag_value_id = source
    on conflict do nothing;
  delete from public.exercise_tags where tag_value_id = source;
  delete from public.tag_values where id = source;
  return n;
end $$;

-- Zwei Unterkategorien zusammenführen
create or replace function public.merge_subcategory(source uuid, target uuid)
returns integer language plpgsql security invoker set search_path = '' as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'Keine Berechtigung'; end if;
  update public.exercises set subcategory_id = target,
    category_id = (select category_id from public.subcategories where id = target)
    where subcategory_id = source;
  get diagnostics n = row_count;
  delete from public.subcategories where id = source;
  return n;
end $$;

-- Reihenfolge speichern: Position = Platz in der übergebenen Liste
create or replace function public.set_positions(tbl text, ids uuid[])
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Keine Berechtigung'; end if;
  if tbl not in ('categories','subcategories','tag_groups','tag_values','collections') then
    raise exception 'Unbekannte Tabelle %', tbl;
  end if;
  execute format(
    'update public.%I t set position = x.ord from unnest($1) with ordinality as x(id, ord) where t.id = x.id', tbl
  ) using ids;
end $$;

-- ═════════════════════════════════════════════
-- Speicher für Bilder und Videos (privat, max. 50 MB pro Datei)
-- ═════════════════════════════════════════════
insert into storage.buckets (id, name, public, file_size_limit)
values ('media', 'media', false, 52428800)
on conflict (id) do update set file_size_limit = excluded.file_size_limit;

drop policy if exists "Admins verwalten Medien" on storage.objects;
create policy "Admins verwalten Medien" on storage.objects for all to authenticated
  using (bucket_id = 'media' and public.is_admin())
  with check (bucket_id = 'media' and public.is_admin());

-- ═════════════════════════════════════════════
-- Live-Sync: Änderungen sofort auf allen Geräten
-- ═════════════════════════════════════════════
do $$
declare t text;
begin
  foreach t in array array[
    'categories','subcategories','tag_groups','tag_group_categories','tag_values',
    'exercises','exercise_tags','exercise_media','exercise_links','favorites','collections','collection_exercises'
  ] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
