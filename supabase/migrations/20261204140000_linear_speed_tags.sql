-- Plyo-Tags auch bei Linear Speed zeigen (für Sprint-Drills wie Hopserlauf, Straight Leg Bounds).
-- In der Live-Datenbank am 2026-12-04 schon erledigt; darf mehrfach laufen.
insert into public.tag_group_categories (tag_group_id, category_id)
select g.id, c.id
from public.tag_groups g, public.categories c
where g.name in ('Richtung', 'Seitigkeit', 'Kontraktion', 'Ausführung', 'Stufe', 'Fortbewegung')
  and c.name = 'Linear Speed'
  and exists (select 1 from public.tag_group_categories x where x.tag_group_id = g.id)  -- "überall" bleibt "überall"
on conflict do nothing;
