"use client";
// Gemeinsamer Zustand der Oberfläche: Filter, Seitenblatt (Detail/Bearbeiten), Dialoge, Hinweise.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Category, Exercise, TagGroup } from "@/lib/types";

// ── Kleine Helfer aus dem Prototyp ───────────

export const HUES = ["#c13d27", "#2f6f9f", "#7a4fb3", "#c27c0e", "#1f8a70", "#3c5568", "#b5527a", "#5f7f22", "#8a5a3c", "#2b7f99"];

export function hueOf(categories: Category[], id: string) {
  const i = Math.max(0, categories.findIndex((c) => c.id === id));
  return HUES[i % HUES.length];
}
export const subName = (categories: Category[], c: string, s: string) =>
  categories.find((x) => x.id === c)?.values.find((v) => v.id === s)?.name || "";
// Ist die Tag-Gruppe bei dieser Kategorie sichtbar? (null = überall)
export const groupVisible = (g: TagGroup, c: string) => !c || !g.cats || g.cats.includes(c);
export const orgVisible = (categories: Category[], c: string) => !c || !!categories.find((x) => x.id === c)?.show_org;
// Namen aller Tags einer Übung, in der Reihenfolge der Gruppen und Werte
export const tagNames = (groups: TagGroup[], e: Exercise) =>
  groups.flatMap((g) => g.values.filter((v) => (e.tags[g.id] || []).includes(v.id)).map((v) => v.name));
// "1 Übung", "3 Übungen"
export const nUebungen = (n: number) => `${n} ${n === 1 ? "Übung" : "Übungen"}`;
export const lines = (t: string) => t.split("\n").map((s) => s.trim()).filter(Boolean);
export const safeLink = (u: string) => (/^https:\/\//.test(u || "") ? u : "");
export const haystack = (categories: Category[], groups: TagGroup[], e: Exercise) =>
  [e.name, e.synonyms, e.short, categories.find((c) => c.id === e.cat)?.name, subName(categories, e.cat, e.sub), ...tagNames(groups, e)]
    .join(" ")
    .toLowerCase();

// ── Filter der Bibliothek ────────────────────

export type Filters = {
  q: string;
  cat: string;
  sub: string;
  tags: Record<string, string[]>;
  players: string;
  age: string;
  fav: boolean;
  coll: string;
  arch: boolean;
  all: boolean; // "Alle Übungen" statt Kachel-Übersicht
};
export const emptyFilters = (): Filters => ({ q: "", cat: "", sub: "", tags: {}, players: "", age: "", fav: false, coll: "", arch: false, all: false });
export const activeFilterCount = (f: Filters) =>
  (f.cat ? 1 : 0) + (f.sub ? 1 : 0) + (f.fav ? 1 : 0) + (f.coll ? 1 : 0) + (/\d/.test(f.players) ? 1 : 0) + (/\d/.test(f.age) ? 1 : 0) + Object.values(f.tags).reduce((a, v) => a + v.length, 0);

// ── Seitenblatt ──────────────────────────────

export type Sheet = { mode: "detail"; id: string } | { mode: "edit"; draft: Exercise; isNew: boolean } | null;

// ── Dialog ───────────────────────────────────

// "read" liest beim Klick z. B. ein Auswahlfeld im Dialog aus (statt eines festen Werts)
export type DialogButton<T> = { label: string; value?: T; read?: () => T; cls?: string };
type DialogState = { title: string; body: React.ReactNode; buttons: DialogButton<unknown>[]; resolve: (v: unknown) => void } | null;

type UI = {
  filters: Filters;
  setFilters: (f: Filters | ((f: Filters) => Filters)) => void;
  sheet: Sheet;
  setSheet: (s: Sheet) => void;
  toast: (text: string) => void;
  ask: <T>(title: string, body: React.ReactNode, buttons: DialogButton<T>[]) => Promise<T>;
};

const UIContext = createContext<UI | null>(null);
export function useUI() {
  const u = useContext(UIContext);
  if (!u) throw new Error("useUI muss innerhalb von <UIProvider> benutzt werden");
  return u;
}

export function UIProvider({ children }: { children: React.ReactNode }) {
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [toastText, setToastText] = useState("");
  const [dialog, setDialog] = useState<DialogState>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const toast = useCallback((text: string) => {
    setToastText(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToastText(""), 3200);
  }, []);

  const ask = useCallback(
    <T,>(title: string, body: React.ReactNode, buttons: DialogButton<T>[]) =>
      new Promise<T>((resolve) => setDialog({ title, body, buttons, resolve: resolve as (v: unknown) => void })),
    [],
  );

  // Escape schließt Dialog bzw. Detailansicht
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (dialog) {
        dialog.resolve(dialog.buttons[0]?.value ?? null);
        setDialog(null);
      } else if (sheet?.mode === "detail") setSheet(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [dialog, sheet]);

  // Solange das Seitenblatt offen ist, scrollt die Seite dahinter nicht
  useEffect(() => {
    document.body.style.overflow = sheet ? "hidden" : "";
  }, [sheet]);

  const value = useMemo(() => ({ filters, setFilters, sheet, setSheet, toast, ask }), [filters, sheet, toast, ask]);

  return (
    <UIContext.Provider value={value}>
      {children}
      {dialog && (
        <div className="dlg">
          <div role="dialog" aria-modal="true">
            <h2>{dialog.title}</h2>
            <div>{dialog.body}</div>
            <div className="bt">
              {dialog.buttons.map((b, i) => (
                <button
                  key={i}
                  className={`btn ${b.cls ?? ""}`}
                  onClick={() => {
                    dialog.resolve(b.read ? b.read() : b.value);
                    setDialog(null);
                  }}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {toastText && <div className="toast">{toastText}</div>}
    </UIContext.Provider>
  );
}
