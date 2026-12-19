"use client";
// Entwürfe der Planung: Jede ungespeicherte Änderung wird sofort im Browser (localStorage) gesichert.
// So geht nichts verloren, wenn man aus Versehen zurückwischt, neu lädt oder den Tab schließt.
// Wichtig: Entwürfe liegen nur auf diesem Gerät. Erst „Speichern“ schreibt in die Datenbank.
import { useEffect, useRef } from "react";
import type { Program, Session } from "@/lib/plan";

export type Draft =
  | { kind: "session"; data: Session; at: number } // at = Zeitpunkt der letzten Änderung
  | { kind: "program"; data: Program; at: number };

const PREFIX = "planDraft:";
const keyOf = (id: string) => PREFIX + id;

export function storeDraft(d: Draft) {
  try {
    localStorage.setItem(keyOf(d.data.id), JSON.stringify(d));
  } catch (err) {
    console.error("Entwurf konnte nicht gesichert werden", err); // z. B. Speicher voll
  }
}

export function clearDraft(id: string) {
  try {
    localStorage.removeItem(keyOf(id));
  } catch {}
}

// Alle Entwürfe, der neueste zuerst
export function listDrafts(): Draft[] {
  const out: Draft[] = [];
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(PREFIX)) continue;
      try {
        const d = JSON.parse(localStorage.getItem(key)!) as Draft;
        if (d?.data?.id) out.push(d);
      } catch {} // beschädigten Eintrag überspringen
    }
  } catch {}
  return out.sort((a, b) => b.at - a.at);
}

// Sichert den Stand bei jeder Änderung. Solange nichts geändert wurde, entsteht kein Entwurf.
// Rückgabe: Ref mit dem neuesten Stand (um nach dem Speichern zu prüfen, ob weitergetippt wurde).
export function useDraft<T extends Session | Program>(kind: Draft["kind"], data: T, initial: T, dirty: boolean) {
  const current = useRef(data);
  useEffect(() => {
    current.current = data;
    if (dirty && data !== initial) storeDraft({ kind, data, at: Date.now() } as Draft);
  }, [kind, data, initial, dirty]);
  return current;
}
