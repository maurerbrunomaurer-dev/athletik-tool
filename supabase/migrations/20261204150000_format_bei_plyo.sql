-- Tag-Gruppe "Format" (Drill · spielerisch · Wettkampf) auch bei Plyo zeigen, z. B. für spielerische Sprung-Varianten.
-- In der Live-Datenbank am 2026-12-04 schon erledigt; darf mehrfach laufen.
insert into public.tag_group_categories (tag_group_id, category_id)
select g.id, c.id from public.tag_groups g, public.categories c
where g.name = 'Format' and c.name = 'Plyo, Jumps & Throws'
on conflict do nothing;
