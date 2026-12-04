-- Stufe "Landen/Abbremsen" entfällt: Landungen und Abbremsen gehören zu "Force/Control".
-- In der Live-Datenbank am 2026-12-04 schon erledigt – diese Datei ist für eine Neueinrichtung
-- und darf mehrfach laufen.

do $$
declare
  src uuid;
  dst uuid;
begin
  select v.id into src from public.tag_values v join public.tag_groups g on g.id = v.group_id
    where g.name = 'Stufe' and v.name = 'Landen/Abbremsen';
  select v.id into dst from public.tag_values v join public.tag_groups g on g.id = v.group_id
    where g.name = 'Stufe' and v.name = 'Force/Control';
  if src is null or dst is null then
    raise notice 'Nichts zu tun.';
    return;
  end if;

  insert into public.exercise_tags (exercise_id, tag_value_id)
    select exercise_id, dst from public.exercise_tags where tag_value_id = src
    on conflict do nothing;
  delete from public.exercise_tags where tag_value_id = src;
  delete from public.tag_values where id = src;

  -- Reihenfolge lückenlos neu nummerieren
  update public.tag_values v set position = x.rn
    from (select id, row_number() over (order by position) as rn
          from public.tag_values where group_id = (select id from public.tag_groups where name = 'Stufe')) x
    where v.id = x.id;
end $$;
