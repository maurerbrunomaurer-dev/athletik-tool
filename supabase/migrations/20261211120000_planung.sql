-- Trainingsplanung (Phase 2 + 3): Einheiten, Strukturvorlagen, Programme
-- Ausführen: Inhalt in Supabase → SQL Editor einfügen und auf "Run" klicken. Darf mehrfach laufen.

-- ── Zusätzliche Felder ──────────────────────
-- Team vorerst als Freitext ("U14"); echte Teams/Vereine kommen später
alter table public.sessions add column if not exists team_label text not null default '';
alter table public.programs add column if not exists team_label text not null default '';
-- Anzahl Wochen eines Programms
alter table public.programs add column if not exists weeks integer not null default 8;

-- Status/Notiz pro Programm-Tag: genau ein Eintrag je Programm, Wochenmuster-Platz und Woche
do $$ begin
  alter table public.session_occurrences add constraint occurrences_unique unique (program_id, slot_id, week_no);
exception when duplicate_object or duplicate_table then null; end $$;

-- ── Einheit speichern (mit Abschnitten und Übungen, alles oder nichts) ──
-- p = { id, kind, name, date, team, duration, notes,
--       sections: [ { id, name, minutes, cat, items: [ { id, exId, sets, amount, unit, rest, note } ] } ] }
create or replace function public.save_session(p jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  s_id uuid := (p->>'id')::uuid;
  sec jsonb;
  it jsonb;
  sec_pos integer := 0;
  it_pos integer;
begin
  if not public.is_admin() then raise exception 'Keine Berechtigung'; end if;

  insert into public.sessions as s (id, kind, name, date, team_label, duration_min, notes, updated_at)
  values (
    s_id, coalesce(p->>'kind', 'session'), coalesce(nullif(p->>'name', ''), 'Ohne Namen'),
    nullif(p->>'date', '')::date, coalesce(p->>'team', ''), nullif(p->>'duration', '')::integer,
    coalesce(p->>'notes', ''), now()
  )
  on conflict (id) do update set
    kind = excluded.kind, name = excluded.name, date = excluded.date, team_label = excluded.team_label,
    duration_min = excluded.duration_min, notes = excluded.notes, updated_at = now();

  -- Abschnitte komplett ersetzen (Übungseinträge hängen per cascade daran)
  delete from public.session_sections where session_id = s_id;
  for sec in select * from jsonb_array_elements(coalesce(p->'sections', '[]'::jsonb)) loop
    sec_pos := sec_pos + 1;
    insert into public.session_sections (id, session_id, name, minutes, category_id, position)
    values ((sec->>'id')::uuid, s_id, coalesce(sec->>'name', ''), coalesce(nullif(sec->>'minutes', '')::integer, 0),
            nullif(sec->>'cat', '')::uuid, sec_pos);
    it_pos := 0;
    for it in select * from jsonb_array_elements(coalesce(sec->'items', '[]'::jsonb)) loop
      it_pos := it_pos + 1;
      insert into public.session_items (id, section_id, exercise_id, position, sets, amount, unit, rest, note)
      values ((it->>'id')::uuid, (sec->>'id')::uuid, (it->>'exId')::uuid, it_pos,
              coalesce(it->>'sets', ''), coalesce(it->>'amount', ''), coalesce(it->>'unit', ''),
              coalesce(it->>'rest', ''), coalesce(it->>'note', ''));
    end loop;
  end loop;
  return s_id;
end $$;

-- ── Programm speichern (Blöcke, Wochenmuster, Wochen, Pausen, Tages-Status) ──
-- p = { id, name, team, start, weeks, notes,
--       blocks: [ { id, name, goal, from, to, slots: [ { id, day, sessionId } ] } ],
--       pauses: [ 3, 7 ], weekNotes: { "1": { goal, notes } },
--       days: [ { slotId, week, status, note } ] }
create or replace function public.save_program(p jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  p_id uuid := (p->>'id')::uuid;
  b jsonb;
  sl jsonb;
  b_pos integer := 0;
begin
  if not public.is_admin() then raise exception 'Keine Berechtigung'; end if;

  insert into public.programs as pr (id, name, team_label, start_date, weeks, notes, updated_at)
  values (p_id, coalesce(nullif(p->>'name', ''), 'Ohne Namen'), coalesce(p->>'team', ''),
          nullif(p->>'start', '')::date, coalesce(nullif(p->>'weeks', '')::integer, 0), coalesce(p->>'notes', ''), now())
  on conflict (id) do update set
    name = excluded.name, team_label = excluded.team_label, start_date = excluded.start_date,
    weeks = excluded.weeks, notes = excluded.notes, updated_at = now();

  -- Reihenfolge wichtig: erst Tages-Status, dann Blöcke (Wochenmuster hängen daran)
  delete from public.session_occurrences where program_id = p_id;
  delete from public.program_blocks where program_id = p_id;
  delete from public.program_weeks where program_id = p_id;
  delete from public.program_pauses where program_id = p_id;

  for b in select * from jsonb_array_elements(coalesce(p->'blocks', '[]'::jsonb)) loop
    b_pos := b_pos + 1;
    insert into public.program_blocks (id, program_id, name, goal, week_from, week_to, position)
    values ((b->>'id')::uuid, p_id, coalesce(b->>'name', ''), coalesce(b->>'goal', ''),
            coalesce(nullif(b->>'from', '')::integer, 1), coalesce(nullif(b->>'to', '')::integer, 1), b_pos);
    for sl in select * from jsonb_array_elements(coalesce(b->'slots', '[]'::jsonb)) loop
      insert into public.block_slots (id, block_id, weekday, session_id)
      values ((sl->>'id')::uuid, (b->>'id')::uuid, (sl->>'day')::smallint, (sl->>'sessionId')::uuid);
    end loop;
  end loop;

  insert into public.program_weeks (program_id, week_no, goals, notes)
  select p_id, w.key::integer, coalesce(w.value->>'goal', ''), coalesce(w.value->>'notes', '')
  from jsonb_each(coalesce(p->'weekNotes', '{}'::jsonb)) w;

  insert into public.program_pauses (program_id, calendar_week)
  select distinct p_id, v::integer from jsonb_array_elements_text(coalesce(p->'pauses', '[]'::jsonb)) v;

  -- Nur Tage zu Wochenmuster-Plätzen, die es noch gibt
  insert into public.session_occurrences (program_id, slot_id, week_no, status, note)
  select p_id, (d->>'slotId')::uuid, (d->>'week')::integer, coalesce(d->>'status', 'planned'), coalesce(d->>'note', '')
  from jsonb_array_elements(coalesce(p->'days', '[]'::jsonb)) d
  where exists (select 1 from public.block_slots s where s.id = (d->>'slotId')::uuid)
  on conflict do nothing;

  return p_id;
end $$;

-- Freigaben (neue Funktionen sind über die Standard-Freigaben schon abgedeckt – sicherheitshalber)
grant execute on function public.save_session(jsonb) to authenticated;
grant execute on function public.save_program(jsonb) to authenticated;

-- Live-Sync auch für die Planung
do $$
declare t text;
begin
  foreach t in array array['sessions','session_sections','session_items','programs','program_blocks','block_slots','program_weeks','program_pauses','session_occurrences'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
