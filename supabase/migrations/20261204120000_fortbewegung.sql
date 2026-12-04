-- Neue Tag-Gruppe "Fortbewegung" (auf der Stelle · in Bewegung), nur bei Plyo sichtbar.
-- In der Live-Datenbank am 2026-12-04 schon angelegt – diese Datei ist für eine Neueinrichtung
-- und darf mehrfach laufen (legt nichts doppelt an).

do $$
declare
  g uuid;
begin
  if exists (select 1 from public.tag_groups where name = 'Fortbewegung') then
    raise notice 'Fortbewegung gibt es schon – nichts zu tun.';
    return;
  end if;

  -- nach "Stufe" einsortieren
  update public.tag_groups set position = position + 1
    where position > (select position from public.tag_groups where name = 'Stufe');

  insert into public.tag_groups (name, multi, position)
  values ('Fortbewegung', false, (select position + 1 from public.tag_groups where name = 'Stufe'))
  returning id into g;

  insert into public.tag_values (group_id, name, position) values
    (g, 'auf der Stelle', 1),
    (g, 'in Bewegung', 2);

  insert into public.tag_group_categories (tag_group_id, category_id)
  select g, id from public.categories where name = 'Plyo, Jumps & Throws';
end $$;
