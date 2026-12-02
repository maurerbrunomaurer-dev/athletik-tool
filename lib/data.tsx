"use client";
// Lädt alle Daten der Bibliothek einmal in den Browser und hält sie aktuell.
// - Bei ein paar hundert Übungen ist das schnell, und Suche/Filter laufen ohne Wartezeit.
// - Supabase Realtime meldet jede Änderung (auch von iPhone/iPad) → wir laden neu.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type { Category, Collection, Exercise, Fields, MediaKind, TagGroup } from "@/lib/types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

export type Data = {
  ready: boolean;
  error: string | null;
  userId: string | null;
  categories: Category[];
  groups: TagGroup[];
  exercises: Exercise[];
  collections: Collection[];
  mediaUrl: (path?: string) => string; // signierte Adresse für ein Bild/Video
  reload: () => Promise<void>;
};

const DataContext = createContext<Data | null>(null);

export function useData() {
  const d = useContext(DataContext);
  if (!d) throw new Error("useData muss innerhalb von <DataProvider> benutzt werden");
  return d;
}

// Supabase liefert höchstens 1000 Zeilen pro Abfrage → seitenweise holen
async function fetchAll(sb: SupabaseClient, table: string, columns = "*", order?: string): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    let q = sb.from(table).select(columns).range(from, from + 999);
    if (order) q = q.order(order);
    const { data, error } = await q;
    if (error) throw error;
    out.push(...((data as unknown as Row[]) ?? []));
    if (!data || data.length < 1000) return out;
  }
}

const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const byPos = (a: Row, b: Row) => (a.position ?? 0) - (b.position ?? 0) || s(a.name).localeCompare(s(b.name), "de");

export function DataProvider({ children }: { children: React.ReactNode }) {
  const sb = useMemo(() => createClient(), []);
  const [state, setState] = useState<Omit<Data, "mediaUrl" | "reload">>({
    ready: false,
    error: null,
    userId: null,
    categories: [],
    groups: [],
    exercises: [],
    collections: [],
  });
  // Signierte Medien-Adressen merken (gelten 1 Stunde), damit Bilder nicht ständig neu laden
  const [urls, setUrls] = useState<Record<string, string>>({});
  const signedAt = useRef(0);
  const urlsRef = useRef(urls);
  const errorRef = useRef<string | null>(null);
  useEffect(() => {
    urlsRef.current = urls;
    errorRef.current = state.error;
  });

  // Laufen mehrere Ladevorgänge gleichzeitig (eigene Änderung + Live-Sync), darf nur der
  // zuletzt gestartete das Ergebnis setzen – sonst überschreibt ein älterer Stand einen neueren.
  const seq = useRef(0);
  const latest = useRef<Promise<void>>(Promise.resolve());

  const loadOnce = useCallback(async (mySeq: number) => {
    try {
      const [{ data: auth }, cats, subs, groups, gcats, vals, exs, etags, media, links, favs, colls, collEx, items] =
        await Promise.all([
          sb.auth.getUser(),
          fetchAll(sb, "categories"),
          fetchAll(sb, "subcategories"),
          fetchAll(sb, "tag_groups"),
          fetchAll(sb, "tag_group_categories"),
          fetchAll(sb, "tag_values"),
          fetchAll(sb, "exercises", "*", "name"),
          fetchAll(sb, "exercise_tags"),
          fetchAll(sb, "exercise_media"),
          fetchAll(sb, "exercise_links"),
          fetchAll(sb, "favorites"),
          fetchAll(sb, "collections"),
          fetchAll(sb, "collection_exercises"),
          fetchAll(sb, "session_items", "exercise_id"),
        ]);

      const categories: Category[] = cats.sort(byPos).map((c) => ({
        id: c.id,
        name: c.name,
        position: c.position,
        archived: c.archived,
        show_org: c.show_org,
        values: subs.filter((x) => x.category_id === c.id).sort(byPos) as Category["values"],
      }));
      const catOrder = categories.map((c) => c.id);

      const tagGroups: TagGroup[] = groups.sort(byPos).map((g) => {
        const cs = gcats.filter((x) => x.tag_group_id === g.id).map((x) => x.category_id as string);
        return {
          id: g.id,
          name: g.name,
          multi: g.multi,
          position: g.position,
          archived: g.archived,
          cats: cs.length ? catOrder.filter((id) => cs.includes(id)) : null,
          values: vals.filter((v) => v.group_id === g.id).sort(byPos) as TagGroup["values"],
        };
      });
      const groupOfValue = new Map(vals.map((v) => [v.id as string, v.group_id as string]));

      // Hilfs-Tabellen nach Übung gruppieren
      const group = (rows: Row[], key: string) => {
        const m = new Map<string, Row[]>();
        rows.forEach((r) => m.set(r[key], [...(m.get(r[key]) ?? []), r]));
        return m;
      };
      const tagsBy = group(etags, "exercise_id");
      const mediaBy = group(media, "exercise_id");
      const collBy = group(collEx, "exercise_id");
      const favSet = new Set(favs.map((f) => f.exercise_id));
      const usage = new Map<string, number>();
      items.forEach((i) => usage.set(i.exercise_id, (usage.get(i.exercise_id) ?? 0) + 1));

      const exercises: Exercise[] = exs.map((e) => {
        const tags: Record<string, string[]> = {};
        (tagsBy.get(e.id) ?? []).forEach((t) => {
          const g = groupOfValue.get(t.tag_value_id);
          if (g) (tags[g] ||= []).push(t.tag_value_id);
        });
        const m: Partial<Record<MediaKind, string>> = {};
        (mediaBy.get(e.id) ?? []).forEach((x) => (m[x.kind as MediaKind] = x.storage_path));
        const fields: Fields = {
          playersMin: s(e.players_min),
          playersMax: s(e.players_max),
          social: s(e.social),
          fieldL: s(e.field_length),
          fieldW: s(e.field_width),
          duration: s(e.duration_min),
          material: s(e.material),
          intensity: s(e.intensity),
          ageFrom: s(e.age_from),
          ageTo: s(e.age_to),
          doseUnit: s(e.dose_unit),
          sets: s(e.dose_sets),
          amount: s(e.dose_amount),
          rest: s(e.dose_rest),
        };
        const prog = links.filter((l) => l.kind === "progression");
        const vari = links.filter((l) => l.kind === "variant");
        return {
          id: e.id,
          name: e.name,
          synonyms: s(e.synonyms),
          short: s(e.short),
          cat: s(e.category_id),
          sub: s(e.subcategory_id),
          archived: e.archived,
          why: s(e.why),
          steps: e.steps ?? [],
          cues: e.cues ?? [],
          errors: e.errors ?? [],
          safety: s(e.safety),
          notes: s(e.notes),
          fields,
          tags,
          media: m,
          videoLink: s(e.video_url),
          regressions: prog.filter((l) => l.to_id === e.id).map((l) => l.from_id),
          progressions: prog.filter((l) => l.from_id === e.id).map((l) => l.to_id),
          variants: [
            ...new Set([
              ...vari.filter((l) => l.from_id === e.id).map((l) => l.to_id),
              ...vari.filter((l) => l.to_id === e.id).map((l) => l.from_id),
            ]),
          ],
          fav: favSet.has(e.id),
          collections: (collBy.get(e.id) ?? []).map((c) => c.collection_id),
          usedInPlans: usage.get(e.id) ?? 0,
        };
      });

      if (mySeq !== seq.current) return; // inzwischen wurde neu geladen → veraltet, verwerfen

      // Neue Medien-Pfade signieren (alle 50 Minuten komplett neu)
      const paths = media.map((x) => x.storage_path as string);
      const stale = Date.now() - signedAt.current > 50 * 60 * 1000;
      const missing = stale ? paths : paths.filter((p) => !urlsRef.current[p]);
      if (missing.length) {
        const { data } = await sb.storage.from("media").createSignedUrls(missing, 3600);
        const next = stale ? {} : { ...urlsRef.current };
        (data ?? []).forEach((d) => d.path && d.signedUrl && (next[d.path] = d.signedUrl));
        if (stale) signedAt.current = Date.now();
        urlsRef.current = next;
        setUrls(next);
      }
      if (mySeq !== seq.current) return;

      setState({
        ready: true,
        error: null,
        userId: auth.user?.id ?? null,
        categories,
        groups: tagGroups,
        exercises,
        collections: colls.sort(byPos).map((c) => ({ id: c.id, name: c.name, position: c.position })),
      });
    } catch (err) {
      console.error(err);
      if (mySeq !== seq.current) return;
      setState((st) => ({ ...st, error: "Die Daten sind gerade nicht erreichbar. Prüfe die Verbindung, die Seite versucht es weiter." }));
    }
  }, [sb]);

  // Neu laden. Das Versprechen erfüllt sich erst, wenn der NEUESTE Stand angezeigt wird.
  const load = useCallback(async () => {
    let p = loadOnce(++seq.current);
    latest.current = p;
    await p;
    // Wurde währenddessen ein neuerer Ladevorgang gestartet, auf den warten
    while (latest.current !== p) {
      p = latest.current;
      await p;
    }
  }, [loadOnce]);

  useEffect(() => {
    load();
    // Live-Sync: jede Änderung in der Datenbank → kurz warten (mehrere Änderungen bündeln) → neu laden
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = sb
      .channel("bibliothek")
      .on("postgres_changes", { event: "*", schema: "public" }, () => {
        clearTimeout(timer);
        timer = setTimeout(load, 400);
      })
      .subscribe();
    // Beim Zurückkehren in die App (z. B. iPhone aus dem Standby) frisch laden
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    // Wenn keine Verbindung: alle 15 s erneut versuchen
    const retry = setInterval(() => {
      if (document.visibilityState === "visible" && errorRef.current) load();
    }, 15000);
    return () => {
      clearTimeout(timer);
      clearInterval(retry);
      document.removeEventListener("visibilitychange", onVisible);
      sb.removeChannel(channel);
    };
  }, [sb, load]);

  const value = useMemo<Data>(
    () => ({ ...state, mediaUrl: (p?: string) => (p ? urls[p] ?? "" : ""), reload: load }),
    [state, urls, load],
  );
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
