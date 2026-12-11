-- Neue Unterkategorie "Wade/Sprunggelenk" unter Kraft (nach "Carry").
-- In der Live-Datenbank am 2026-12-11 schon angelegt; darf mehrfach laufen.
do $$
declare k uuid; pos integer;
begin
  select id into k from public.categories where name = 'Kraft';
  if k is null or exists (select 1 from public.subcategories where category_id = k and name = 'Wade/Sprunggelenk') then return; end if;
  select position into pos from public.subcategories where category_id = k and name = 'Carry';
  update public.subcategories set position = position + 1 where category_id = k and position > coalesce(pos, 0);
  insert into public.subcategories (category_id, name, position) values (k, 'Wade/Sprunggelenk', coalesce(pos, 0) + 1);
end $$;
