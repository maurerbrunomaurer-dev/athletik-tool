-- Neue Unterkategorie "Atmung" unter Mobility (am Ende).
-- In der Live-Datenbank am 2026-12-15 schon angelegt; darf mehrfach laufen.
insert into public.subcategories (category_id, name, position)
select c.id, 'Atmung', coalesce((select max(position) from public.subcategories where category_id = c.id), 0) + 1
from public.categories c
where c.name = 'Mobility'
  and not exists (select 1 from public.subcategories s where s.category_id = c.id and s.name = 'Atmung');
