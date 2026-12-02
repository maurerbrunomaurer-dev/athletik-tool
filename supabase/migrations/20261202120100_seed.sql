-- Startdaten: Kategorien, Unterkategorien, Tag-Gruppen, Tag-Werte und Beispielübungen
-- Ausführen NACH 20261202120000_schema.sql. Läuft nur, solange noch keine Kategorien existieren.

do $$
declare
  e1 uuid := gen_random_uuid();  -- Lateraler Hürdensprung
  e2 uuid := gen_random_uuid();  -- Schwänzchenfangen
  e3 uuid := gen_random_uuid();  -- Nordic Hamstring Curl
  e4 uuid := gen_random_uuid();  -- Lateral Hop ohne Hürde (Regression zu e1)
  e5 uuid := gen_random_uuid();  -- Kontinuierliche laterale Sprünge (Progression zu e1)
begin
  if exists (select 1 from public.categories) then
    raise notice 'Startdaten sind schon vorhanden – nichts zu tun.';
    return;
  end if;

  -- ── Hauptkategorien (show_org = Organisationsfelder anzeigen) ──
  insert into public.categories (name, position, show_org) values
    ('Warm-up', 1, true),
    ('Mobility', 2, false),
    ('Linear Speed', 3, true),
    ('COD & Agility', 4, true),
    ('Plyo, Jumps & Throws', 5, false),
    ('Kraft', 6, false),
    ('Konditionierung', 7, true),
    ('Koordination & Grundfertigkeiten', 8, true);

  -- ── Unterkategorien ──
  insert into public.subcategories (category_id, name, position)
  select c.id, s.name, s.ord
  from public.categories c
  join (values
    ('Warm-up', 'Raise', 1), ('Warm-up', 'Aktivierung', 2), ('Warm-up', 'Potentiation', 3), ('Warm-up', 'Games', 4),
    ('Mobility', 'statisch', 1), ('Mobility', 'dynamisch', 2), ('Mobility', 'aktiv/End-Range', 3), ('Mobility', 'PNF', 4),
    ('Linear Speed', 'Beschleunigung', 1), ('Linear Speed', 'Maximalgeschwindigkeit', 2), ('Linear Speed', 'Sprint-Drills', 3), ('Linear Speed', 'Widerstandssprints', 4),
    ('COD & Agility', 'Abbremsen', 1), ('COD & Agility', 'Shuffle/Crossover', 2), ('COD & Agility', 'Cuts', 3), ('COD & Agility', 'reaktive Agility', 4),
    ('Plyo, Jumps & Throws', 'Sprünge (beidbeinig)', 1), ('Plyo, Jumps & Throws', 'Hops & Bounds (einbeinig/wechselseitig)', 2),
    ('Plyo, Jumps & Throws', 'Würfe (Medizinball)', 3), ('Plyo, Jumps & Throws', 'Beladen ballistisch', 4),
    ('Kraft', 'Squat', 1), ('Kraft', 'Hinge', 2), ('Kraft', 'Lunge/Single-Leg', 3), ('Kraft', 'Push horizontal', 4),
    ('Kraft', 'Push vertikal', 5), ('Kraft', 'Pull horizontal', 6), ('Kraft', 'Pull vertikal', 7), ('Kraft', 'Carry', 8),
    ('Kraft', 'Rumpf Anti-Extension', 9), ('Kraft', 'Rumpf Anti-Rotation', 10), ('Kraft', 'Rumpf Anti-Lateralflexion', 11), ('Kraft', 'Rumpf Rotation', 12),
    ('Konditionierung', 'aerob', 1), ('Konditionierung', 'Intervalle', 2), ('Konditionierung', 'Spielformen', 3),
    ('Koordination & Grundfertigkeiten', 'Laufen', 1), ('Koordination & Grundfertigkeiten', 'Springen', 2),
    ('Koordination & Grundfertigkeiten', 'Werfen', 3), ('Koordination & Grundfertigkeiten', 'Fangen', 4),
    ('Koordination & Grundfertigkeiten', 'Balance', 5)
  ) as s(cat, name, ord) on s.cat = c.name;

  -- ── Tag-Gruppen ──
  insert into public.tag_groups (name, multi, position) values
    ('Richtung', true, 1),
    ('Seitigkeit', false, 2),
    ('Ziel', true, 3),
    ('Kontraktion', true, 4),
    ('Ausführung', false, 5),
    ('Stufe', false, 6),
    ('Format', false, 7),
    ('Level', false, 8),
    ('Region/Gelenk', true, 9),
    ('Equipment', true, 10);

  -- ── Tag-Werte ──
  insert into public.tag_values (group_id, name, position)
  select g.id, v.name, v.ord
  from public.tag_groups g
  join (values
    ('Richtung', 'vertikal', 1), ('Richtung', 'horizontal', 2), ('Richtung', 'lateral', 3), ('Richtung', 'rotatorisch', 4), ('Richtung', 'multidirektional', 5),
    ('Seitigkeit', 'bilateral', 1), ('Seitigkeit', 'unilateral', 2), ('Seitigkeit', 'alternierend', 3),
    ('Ziel', 'Technik', 1), ('Ziel', 'Stabilität', 2), ('Ziel', 'Force Production', 3), ('Ziel', 'Force Absorption', 4),
    ('Ziel', 'Maximalkraft', 5), ('Ziel', 'Hypertrophie', 6), ('Ziel', 'Power', 7), ('Ziel', 'Reaktivkraft', 8),
    ('Ziel', 'Kraftausdauer', 9), ('Ziel', 'Verletzungsprävention', 10),
    ('Kontraktion', 'isometrisch', 1), ('Kontraktion', 'exzentrisch', 2), ('Kontraktion', 'konzentrisch', 3),
    ('Kontraktion', 'DVZ kurz (< 250 ms)', 4), ('Kontraktion', 'DVZ lang (> 250 ms)', 5),
    ('Ausführung', 'einzeln (mit Stopp)', 1), ('Ausführung', 'wiederholt', 2), ('Ausführung', 'kontinuierlich', 3),
    ('Stufe', 'Landen/Abbremsen', 1), ('Stufe', 'Extensiv', 2), ('Stufe', 'Force/Control', 3), ('Stufe', 'Reaktiv', 4),
    ('Format', 'Drill', 1), ('Format', 'spielerisch', 2), ('Format', 'Wettkampf', 3),
    ('Level', '1', 1), ('Level', '2', 2), ('Level', '3', 3), ('Level', '4', 4), ('Level', '5', 5),
    ('Region/Gelenk', 'Sprunggelenk', 1), ('Region/Gelenk', 'Knie', 2), ('Region/Gelenk', 'Hüfte', 3), ('Region/Gelenk', 'Leiste', 4),
    ('Region/Gelenk', 'Wirbelsäule', 5), ('Region/Gelenk', 'Schulter', 6), ('Region/Gelenk', 'Ganzkörper', 7),
    ('Equipment', 'ohne', 1), ('Equipment', 'Kurzhantel', 2), ('Equipment', 'Langhantel', 3), ('Equipment', 'Kettlebell', 4),
    ('Equipment', 'Box', 5), ('Equipment', 'Hürde', 6), ('Equipment', 'Band', 7), ('Equipment', 'Medizinball', 8),
    ('Equipment', 'Schlitten', 9), ('Equipment', 'Hütchen', 10), ('Equipment', 'Leibchen', 11), ('Equipment', 'Ball', 12)
  ) as v(grp, name, ord) on v.grp = g.name;

  -- ── Sichtbarkeit pro Kategorie (Level und Equipment: überall = keine Zeile) ──
  insert into public.tag_group_categories (tag_group_id, category_id)
  select g.id, c.id
  from (values
    ('Richtung', 'Warm-up'), ('Richtung', 'COD & Agility'), ('Richtung', 'Plyo, Jumps & Throws'), ('Richtung', 'Koordination & Grundfertigkeiten'),
    ('Seitigkeit', 'Plyo, Jumps & Throws'), ('Seitigkeit', 'Kraft'), ('Seitigkeit', 'Koordination & Grundfertigkeiten'),
    ('Ziel', 'Kraft'),
    ('Kontraktion', 'Plyo, Jumps & Throws'), ('Kontraktion', 'Kraft'),
    ('Ausführung', 'Plyo, Jumps & Throws'),
    ('Stufe', 'Plyo, Jumps & Throws'),
    ('Format', 'Warm-up'), ('Format', 'Linear Speed'), ('Format', 'COD & Agility'), ('Format', 'Konditionierung'), ('Format', 'Koordination & Grundfertigkeiten'),
    ('Region/Gelenk', 'Warm-up'), ('Region/Gelenk', 'Mobility'), ('Region/Gelenk', 'Kraft')
  ) as x(grp, cat)
  join public.tag_groups g on g.name = x.grp
  join public.categories c on c.name = x.cat;

  -- ── Beispielübungen ──
  insert into public.exercises (id, name, synonyms, short, category_id, subcategory_id, why, steps, cues, errors, safety, dose_unit, dose_sets, dose_amount, dose_rest)
  values (
    e1, 'Lateraler Hürdensprung mit Stabilisieren', 'Lateral Hurdle Jump and Stick',
    'Beidbeiniger Sprung seitlich über eine Hürde mit stabiler Landung.',
    (select id from public.categories where name = 'Plyo, Jumps & Throws'),
    (select id from public.subcategories where name = 'Sprünge (beidbeinig)'),
    'Die Spieler lernen, seitlich kraftvoll abzuspringen und die Landung sicher abzufangen. Das schützt Knie und Sprunggelenke bei Richtungswechseln im Spiel.',
    array['Stell dich seitlich neben die Hürde, Füße hüftbreit, leicht in den Knien.',
          'Hol mit den Armen Schwung und spring seitlich über die Hürde.',
          'Lande auf beiden Füßen gleichzeitig, Knie zeigen nach vorn über die Zehen.',
          'Halte die Landeposition 2 Sekunden, dann umdrehen und zurück.'],
    array['Lande leise', 'Halte die Position 2 Sekunden'],
    array['Knie fällt nach innen → Knie über die Zehen schieben, Hürde niedriger stellen.'],
    'Niedrige Hürde wählen, bis die Landung sauber ist.',
    'Kontakte', '3', '6', '60 s'
  );

  insert into public.exercises (id, name, short, category_id, subcategory_id, why, steps, cues, players_min, players_max, social, field_length, field_width, duration_min, material, intensity, age_from, age_to)
  values (
    e2, 'Schwänzchenfangen mit Richtungswechseln', 'Jeder hat ein Leibchen hinten im Hosenbund und versucht, anderen ihres zu klauen.',
    (select id from public.categories where name = 'Warm-up'),
    (select id from public.subcategories where name = 'Games'),
    'Ein spielerisches Aufwärmen mit vielen schnellen Richtungswechseln. Puls und Körpertemperatur steigen, und die Spieler sind sofort konzentriert dabei.',
    array['Jeder steckt ein Leibchen hinten in den Hosenbund (Schwänzchen).',
          'Auf Startsignal versuchen alle, anderen das Schwänzchen zu klauen.',
          'Wer seins verliert, holt sich ein neues beim Trainer und spielt weiter.',
          'Nach 1 Minute kurze Pause, dann neue Runde.'],
    array['Augen hoch, Lücken suchen', 'Kleine schnelle Schritte vor dem Richtungswechsel'],
    8, 24, 'Team', 20, 20, 5, '1 Leibchen pro Spieler, 4 Hütchen', 'mittel', 9, 15
  );

  insert into public.exercises (id, name, synonyms, short, category_id, subcategory_id, why, steps, cues, errors, safety, dose_unit, dose_sets, dose_amount, dose_rest)
  values (
    e3, 'Nordic Hamstring Curl', 'Nordics, Nordic Curl',
    'Aus dem Knien langsam nach vorn kippen, gebremst von der hinteren Oberschenkelmuskulatur.',
    (select id from public.categories where name = 'Kraft'),
    (select id from public.subcategories where name = 'Hinge'),
    'Kräftigt die hintere Oberschenkelmuskulatur genau in der Bewegung, in der sie beim Sprinten oft reißt. Gilt als eine der wirksamsten Übungen gegen Zerrungen.',
    array['Knie auf eine weiche Unterlage, ein Partner hält die Fersen fest.',
          'Körper von Knie bis Kopf gerade, Hüfte gestreckt.',
          'Langsam nach vorn kippen und so lange wie möglich bremsen.',
          'Mit den Händen abfangen, mit den Händen zurückdrücken.'],
    array['Bleib ein Brett von Knie bis Kopf', 'Fall so langsam wie möglich'],
    array['Hüfte knickt ein → Po anspannen, Körper bleibt gerade.'],
    'Neu einsteigen mit wenigen Wiederholungen; Muskelkater ist am Anfang normal.',
    'Wiederholungen', '3', '5', '90 s'
  );

  -- Zwei kurze Übungen, damit Regression und Progression von Übung 1 verknüpft werden können
  insert into public.exercises (id, name, short, category_id, subcategory_id, dose_unit)
  values
    (e4, 'Lateral Hop ohne Hürde', 'Seitlicher beidbeiniger Sprung über eine Linie mit stabiler Landung.',
     (select id from public.categories where name = 'Plyo, Jumps & Throws'),
     (select id from public.subcategories where name = 'Sprünge (beidbeinig)'), 'Kontakte'),
    (e5, 'Kontinuierliche laterale Sprünge', 'Seitliche Sprünge über die Hürde hin und her ohne Pause.',
     (select id from public.categories where name = 'Plyo, Jumps & Throws'),
     (select id from public.subcategories where name = 'Sprünge (beidbeinig)'), 'Kontakte');

  -- Tags der Beispielübungen
  insert into public.exercise_tags (exercise_id, tag_value_id)
  select x.ex, v.id
  from (values
    (e1, 'Richtung', 'lateral'), (e1, 'Seitigkeit', 'bilateral'), (e1, 'Ziel', 'Force Production'), (e1, 'Ziel', 'Force Absorption'),
    (e1, 'Kontraktion', 'DVZ lang (> 250 ms)'), (e1, 'Ausführung', 'einzeln (mit Stopp)'), (e1, 'Stufe', 'Force/Control'),
    (e1, 'Level', '2'), (e1, 'Equipment', 'Hürde'),
    (e2, 'Format', 'spielerisch'), (e2, 'Richtung', 'multidirektional'), (e2, 'Level', '1'), (e2, 'Equipment', 'Leibchen'),
    (e3, 'Kontraktion', 'exzentrisch'), (e3, 'Seitigkeit', 'bilateral'), (e3, 'Ziel', 'Verletzungsprävention'), (e3, 'Ziel', 'Maximalkraft'),
    (e3, 'Region/Gelenk', 'Knie'), (e3, 'Region/Gelenk', 'Hüfte'), (e3, 'Level', '3'), (e3, 'Equipment', 'ohne'),
    (e4, 'Richtung', 'lateral'), (e4, 'Seitigkeit', 'bilateral'), (e4, 'Stufe', 'Landen/Abbremsen'), (e4, 'Level', '1'), (e4, 'Equipment', 'ohne'),
    (e5, 'Richtung', 'lateral'), (e5, 'Seitigkeit', 'bilateral'), (e5, 'Ausführung', 'kontinuierlich'), (e5, 'Stufe', 'Reaktiv'),
    (e5, 'Kontraktion', 'DVZ kurz (< 250 ms)'), (e5, 'Level', '3'), (e5, 'Equipment', 'Hürde')
  ) as x(ex, grp, val)
  join public.tag_groups g on g.name = x.grp
  join public.tag_values v on v.group_id = g.id and v.name = x.val;

  -- Regression / Progression
  insert into public.exercise_links (from_id, to_id, kind) values
    (e4, e1, 'progression'),
    (e1, e5, 'progression');

  raise notice 'Startdaten angelegt.';
end $$;
