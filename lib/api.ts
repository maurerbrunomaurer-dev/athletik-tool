"use client";
// Alle Schreib-Aktionen an die Datenbank an einem Ort.
// Jede Funktion wirft bei einem Fehler – die Oberfläche zeigt dann einen Hinweis.
import { createClient } from "@/lib/supabase/client";
import type { Exercise, MediaKind, TagGroup } from "@/lib/types";

const sb = () => createClient();

async function check<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data;
}

// Zahlenfelder: nur Ziffern behalten (wie im Prototyp), "" = leer
export const num = (v: string) => {
  const n = parseInt(String(v).replace(/\D/g, ""), 10);
  return isNaN(n) ? "" : String(n);
};

// ── Übungen ──────────────────────────────────

export async function saveExercise(e: Exercise) {
  const f = e.fields;
  await check(
    sb().rpc("save_exercise", {
      p: {
        id: e.id,
        name: e.name,
        synonyms: e.synonyms,
        short: e.short,
        category_id: e.cat,
        subcategory_id: e.sub,
        archived: e.archived,
        why: e.why,
        steps: e.steps,
        cues: e.cues,
        errors: e.errors,
        safety: e.safety,
        notes: e.notes,
        players_min: num(f.playersMin),
        players_max: num(f.playersMax),
        social: f.social,
        field_length: num(f.fieldL),
        field_width: num(f.fieldW),
        duration_min: num(f.duration),
        material: f.material,
        intensity: f.intensity,
        age_from: num(f.ageFrom),
        age_to: num(f.ageTo),
        dose_unit: f.doseUnit,
        dose_sets: f.sets,
        dose_amount: f.amount,
        dose_rest: f.rest,
        video_url: e.videoLink,
        tag_ids: Object.values(e.tags).flat(),
        regressions: e.regressions,
        progressions: e.progressions,
        variants: e.variants,
        media: e.media,
      },
    }),
  );
}

export async function setExerciseArchived(id: string, archived: boolean) {
  await check(sb().from("exercises").update({ archived }).eq("id", id));
}

export async function setFavorite(id: string, on: boolean) {
  if (on) await check(sb().from("favorites").upsert({ exercise_id: id }));
  else await check(sb().from("favorites").delete().eq("exercise_id", id));
}

export async function setInCollection(exerciseId: string, collectionId: string, on: boolean) {
  const t = sb().from("collection_exercises");
  if (on) await check(t.upsert({ exercise_id: exerciseId, collection_id: collectionId }));
  else await check(t.delete().eq("exercise_id", exerciseId).eq("collection_id", collectionId));
}

// Endgültig löschen – inklusive der hochgeladenen Dateien
export async function deleteExercise(e: Exercise, allExercises: Exercise[]) {
  await check(sb().from("exercises").delete().eq("id", e.id));
  // Dateien nur löschen, wenn keine andere Übung (z. B. eine Kopie) sie noch nutzt
  const used = new Set(allExercises.filter((o) => o.id !== e.id).flatMap((o) => Object.values(o.media)));
  const paths = Object.values(e.media).filter((p): p is string => !!p && !used.has(p));
  if (paths.length) await sb().storage.from("media").remove(paths);
}

// Datei hochladen → Pfad im Storage zurückgeben
export async function uploadMedia(exerciseId: string, kind: MediaKind, file: File) {
  const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${exerciseId}/${kind}-${Date.now()}.${ext}`;
  await check(sb().storage.from("media").upload(path, file, { contentType: file.type, upsert: false }));
  return path;
}

// ── Kategorien, Tag-Gruppen, Werte ───────────

type Table = "categories" | "subcategories" | "tag_groups" | "tag_values" | "collections";

export async function insertRow(table: Table, row: Record<string, unknown>) {
  return check(sb().from(table).insert(row).select("id").single()) as Promise<{ id: string }>;
}
export async function updateRow(table: Table, id: string, patch: Record<string, unknown>) {
  await check(sb().from(table).update(patch).eq("id", id));
}
export async function deleteRow(table: Table, id: string) {
  await check(sb().from(table).delete().eq("id", id));
}
export async function setPositions(table: Table, ids: string[]) {
  await check(sb().rpc("set_positions", { tbl: table, ids }));
}
export async function mergeTagValue(source: string, target: string) {
  return check(sb().rpc("merge_tag_value", { source, target })) as Promise<number>;
}
export async function mergeSubcategory(source: string, target: string) {
  return check(sb().rpc("merge_subcategory", { source, target })) as Promise<number>;
}

// Sichtbarkeit einer Tag-Gruppe bei einer Kategorie umschalten.
// Keine Zeile in tag_group_categories = überall sichtbar.
// Jeder Fall ist genau EIN Datenbank-Befehl – so gibt es nie einen halben Zwischenstand.
export async function toggleGroupCategory(g: TagGroup, catId: string, allCatIds: string[]) {
  const t = () => sb().from("tag_group_categories");
  const row = (c: string) => ({ tag_group_id: g.id, category_id: c });
  if (!g.cats) {
    // Bisher überall sichtbar → ab jetzt bei allen außer dieser Kategorie
    await check(t().insert(allCatIds.filter((c) => c !== catId).map(row)));
  } else if (g.cats.includes(catId)) {
    // Ausschalten. War es die letzte Kategorie, ist die Gruppe danach wieder überall sichtbar.
    await check(t().delete().eq("tag_group_id", g.id).eq("category_id", catId));
  } else if (g.cats.length + 1 >= allCatIds.length) {
    // Einschalten, und danach wären alle gewählt → keine Zeilen nötig (= überall)
    await check(t().delete().eq("tag_group_id", g.id));
  } else {
    await check(t().upsert(row(catId), { ignoreDuplicates: true }));
  }
}

// Für "Duplizieren": Dateien kopieren, damit Original und Kopie unabhängig bleiben
export async function copyMedia(media: Exercise["media"], newExerciseId: string) {
  const out: Exercise["media"] = {};
  for (const [kind, path] of Object.entries(media) as [MediaKind, string][]) {
    if (!path) continue;
    const to = `${newExerciseId}/${path.split("/").pop()}`;
    await check(sb().storage.from("media").copy(path, to));
    out[kind] = to;
  }
  return out;
}

export async function removeMedia(paths: string[]) {
  await sb().storage.from("media").remove(paths);
}
