// Import-Skript für diktierte Übungen: JSON-Datei → Datenbank
//
// Aufruf:
//   npm run import -- scripts/uebungen.json            → nur prüfen und Übersicht zeigen (nichts wird gespeichert)
//   npm run import -- scripts/uebungen.json --anlegen  → wirklich anlegen
//
// Optionen:
//   --neue-werte   unbekannte Tag-Werte automatisch in der Tag-Gruppe anlegen (sonst: Fehler)
//   --ersetzen     Übungen mit gleichem Namen überschreiben (sonst: übersprungen)
//
// Kategorien, Unterkategorien, Tags und Verknüpfungen werden per NAME angegeben
// (Groß-/Kleinschreibung egal). Aufbau: siehe scripts/beispiel-import.json.
//
// Braucht in .env.local: NEXT_PUBLIC_SUPABASE_URL und SUPABASE_SECRET_KEY.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const APPLY = args.includes("--anlegen");
const NEW_VALUES = args.includes("--neue-werte");
const REPLACE = args.includes("--ersetzen");

if (!file) {
  console.error("Bitte eine JSON-Datei angeben, z. B.: npm run import -- scripts/uebungen.json");
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL oder SUPABASE_SECRET_KEY fehlt in .env.local.");
  process.exit(1);
}
// Der Secret Key umgeht die Zugriffsregeln – deshalb nur hier im Skript, nie im Browser.
const sb = createClient(url, key, { auth: { persistSession: false } });

const SOCIAL = ["einzeln", "Partner", "Kleingruppe", "Team"];
const INTENSITY = ["niedrig", "mittel", "hoch"];
const DOSE = ["Wiederholungen", "Kontakte", "Distanz", "Zeit"];

const norm = (s) => String(s ?? "").trim().toLowerCase();
const int = (v) => {
  if (v === undefined || v === null || v === "") return null;
  const n = parseInt(String(v).replace(/[^\d]/g, ""), 10); // "U13" → 13
  return isNaN(n) ? null : n;
};
const dec = (v) => (v === undefined || v === null || v === "" ? null : Number(String(v).replace(",", ".")));
const list = (v) => (Array.isArray(v) ? v : v ? String(v).split("\n") : []).map((x) => String(x).trim()).filter(Boolean);
const pick = (allowed, v, label, errs) => {
  if (!v) return null;
  const hit = allowed.find((a) => norm(a) === norm(v));
  if (!hit) errs.push(`${label} „${v}“ unbekannt (erlaubt: ${allowed.join(", ")})`);
  return hit ?? null;
};

async function all(table) {
  const { data, error } = await sb.from(table).select("*").limit(10000);
  if (error) throw new Error(`${table}: ${error.message}`);
  return data;
}

const input = JSON.parse(readFileSync(file, "utf8"));
const items = Array.isArray(input) ? input : input.exercises;
if (!Array.isArray(items)) {
  console.error('Die Datei muss eine Liste sein oder { "exercises": [ … ] } enthalten.');
  process.exit(1);
}

const [cats, subs, groups, values, existing] = await Promise.all([
  all("categories"),
  all("subcategories"),
  all("tag_groups"),
  all("tag_values"),
  all("exercises"),
]);
const existingByName = new Map(existing.map((e) => [norm(e.name), e]));
const importNames = new Set(items.map((x) => norm(x.name)));
const toCreate = new Map(); // "gruppeId|wert" → { group, name }

// ── 1. Prüfen ───────────────────────────────
const plan = items.map((x, i) => {
  const errs = [];
  const warn = [];
  const name = String(x.name ?? "").trim();
  if (!name) errs.push("Name fehlt");

  const cat = cats.find((c) => norm(c.name) === norm(x.category));
  if (!cat) errs.push(`Kategorie „${x.category ?? ""}“ unbekannt`);
  const sub = x.subcategory ? subs.find((s) => s.category_id === cat?.id && norm(s.name) === norm(x.subcategory)) : null;
  if (x.subcategory && cat && !sub) errs.push(`Unterkategorie „${x.subcategory}“ gibt es bei „${cat.name}“ nicht`);

  const tagIds = [];
  const tagText = [];
  for (const [gName, raw] of Object.entries(x.tags ?? {})) {
    const g = groups.find((y) => norm(y.name) === norm(gName));
    if (!g) {
      errs.push(`Tag-Gruppe „${gName}“ unbekannt`);
      continue;
    }
    const vals = (Array.isArray(raw) ? raw : [raw]).map(String);
    if (!g.multi && vals.length > 1) errs.push(`„${g.name}“ ist Einfachauswahl, aber ${vals.length} Werte angegeben`);
    for (const v of vals) {
      const hit = values.find((y) => y.group_id === g.id && norm(y.name) === norm(v));
      if (hit) tagIds.push(hit.id);
      else if (NEW_VALUES) {
        toCreate.set(`${g.id}|${norm(v)}`, { group: g, name: v.trim() });
        tagIds.push(`neu:${g.id}|${norm(v)}`);
        warn.push(`neuer Wert „${v}“ in „${g.name}“`);
      } else errs.push(`Tag „${v}“ gibt es in „${g.name}“ nicht (mit --neue-werte anlegen)`);
      tagText.push(v);
    }
  }

  // Verknüpfungen: Ziel muss in der Datenbank oder in derselben Datei stehen
  const links = {};
  for (const k of ["regressions", "progressions", "variants"]) {
    links[k] = list(x[k]);
    for (const t of links[k]) if (!existingByName.has(norm(t)) && !importNames.has(norm(t))) errs.push(`Verknüpfung „${t}“ nicht gefunden`);
  }

  const dup = existingByName.get(norm(name));
  if (dup && !REPLACE) warn.push("gibt es schon → wird übersprungen (mit --ersetzen überschreiben)");

  const row = {
    name,
    synonyms: String(x.synonyms ?? ""),
    short: String(x.short ?? ""),
    category_id: cat?.id ?? null,
    subcategory_id: sub?.id ?? null,
    why: String(x.why ?? ""),
    steps: list(x.steps),
    cues: list(x.cues),
    errors: list(x.errors),
    safety: String(x.safety ?? ""),
    notes: String(x.notes ?? ""),
    players_min: int(x.players_min),
    players_max: int(x.players_max),
    social: pick(SOCIAL, x.social, "Sozialform", errs),
    field_length: dec(x.field_length),
    field_width: dec(x.field_width),
    duration_min: int(x.duration_min),
    material: String(x.material ?? ""),
    intensity: pick(INTENSITY, x.intensity, "Intensität", errs),
    age_from: int(x.age_from),
    age_to: int(x.age_to),
    dose_unit: pick(DOSE, x.dose_unit, "Dosierung", errs),
    dose_sets: String(x.dose_sets ?? ""),
    dose_amount: String(x.dose_amount ?? ""),
    dose_rest: String(x.dose_rest ?? ""),
    video_url: String(x.video_url ?? ""),
  };
  return { i: i + 1, name, cat, sub, row, tagIds, tagText, links, errs, warn, skip: !!dup && !REPLACE, dupId: dup?.id };
});

// ── 2. Übersicht ────────────────────────────
console.log(`\n${items.length} Übungen in ${file}\n`);
for (const p of plan) {
  const mark = p.errs.length ? "✗" : p.skip ? "–" : "✓";
  console.log(`${mark} ${p.i}. ${p.name || "(ohne Namen)"}`);
  console.log(`    ${p.cat?.name ?? "?"}${p.sub ? " › " + p.sub.name : ""}${p.tagText.length ? " · " + p.tagText.join(" · ") : ""}`);
  const l = Object.entries(p.links).filter(([, v]) => v.length).map(([k, v]) => `${{ regressions: "Regression", progressions: "Progression", variants: "Variante" }[k]}: ${v.join(", ")}`);
  if (l.length) console.log(`    ${l.join(" · ")}`);
  p.warn.forEach((w) => console.log(`    Hinweis: ${w}`));
  p.errs.forEach((e) => console.log(`    FEHLER: ${e}`));
}
const bad = plan.filter((p) => p.errs.length);
const ok = plan.filter((p) => !p.errs.length && !p.skip);
console.log(`\n${ok.length} anlegen · ${plan.filter((p) => p.skip).length} übersprungen · ${bad.length} mit Fehlern`);

if (bad.length) {
  console.log("\nBitte zuerst die Fehler beheben – es wurde nichts gespeichert.");
  process.exit(1);
}
if (!APPLY) {
  console.log("\nNur Probelauf. Zum Anlegen: dasselbe mit --anlegen am Ende.");
  process.exit(0);
}

// ── 3. Anlegen ──────────────────────────────
// Neue Tag-Werte
const newIds = {};
for (const [k, { group, name }] of toCreate) {
  const pos = values.filter((v) => v.group_id === group.id).length + 1;
  const { data, error } = await sb.from("tag_values").insert({ group_id: group.id, name, position: pos }).select("id").single();
  if (error) throw new Error(`Tag-Wert „${name}“: ${error.message}`);
  newIds[k] = data.id;
  values.push({ id: data.id, group_id: group.id, name });
}

const idByName = new Map(existing.map((e) => [norm(e.name), e.id]));
for (const p of ok) {
  const id = p.dupId ?? crypto.randomUUID();
  const { error } = await sb.from("exercises").upsert({ id, ...p.row, updated_at: new Date().toISOString() });
  if (error) throw new Error(`„${p.name}“: ${error.message}`);
  idByName.set(norm(p.name), id);
  p.id = id;
  await sb.from("exercise_tags").delete().eq("exercise_id", id);
  const tagRows = [...new Set(p.tagIds.map((t) => (t.startsWith("neu:") ? newIds[t.slice(4)] : t)))].map((t) => ({ exercise_id: id, tag_value_id: t }));
  if (tagRows.length) {
    const r = await sb.from("exercise_tags").insert(tagRows);
    if (r.error) throw new Error(`Tags von „${p.name}“: ${r.error.message}`);
  }
}

// Verknüpfungen erst am Ende, damit auch Übungen aus derselben Datei gefunden werden
const linkRows = [];
for (const p of ok) {
  for (const t of p.links.progressions) linkRows.push({ from_id: p.id, to_id: idByName.get(norm(t)), kind: "progression" });
  for (const t of p.links.regressions) linkRows.push({ from_id: idByName.get(norm(t)), to_id: p.id, kind: "progression" });
  for (const t of p.links.variants) linkRows.push({ from_id: p.id, to_id: idByName.get(norm(t)), kind: "variant" });
}
// Varianten gelten in beide Richtungen → "A↔B" nur einmal speichern, auch wenn beide Übungen sich nennen
const seen = new Set();
const valid = linkRows.filter((l) => {
  if (!l.from_id || !l.to_id || l.from_id === l.to_id) return false;
  const key = l.kind === "variant" ? [l.from_id, l.to_id].sort().join("|") + "|v" : `${l.from_id}|${l.to_id}|p`;
  if (seen.has(key)) return false;
  seen.add(key);
  return true;
});
if (valid.length) {
  const r = await sb.from("exercise_links").upsert(valid, { ignoreDuplicates: true });
  if (r.error) throw new Error(`Verknüpfungen: ${r.error.message}`);
}

console.log(`\nFertig: ${ok.length} Übungen gespeichert${toCreate.size ? `, ${toCreate.size} neue Tag-Werte` : ""}, ${valid.length} Verknüpfungen.`);
