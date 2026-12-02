"use client";
// Zeigt das Seitenblatt rechts: Detailansicht oder Bearbeiten
import { useEffect, useRef } from "react";
import { useData } from "@/lib/data";
import { useUI } from "@/lib/ui";
import { ExerciseDetail } from "./ExerciseDetail";
import { ExerciseEdit } from "./ExerciseEdit";

export function SheetHost() {
  const { sheet, setSheet } = useUI();
  const { exercises } = useData();
  const ref = useRef<HTMLDivElement>(null);
  const key = !sheet ? "" : sheet.mode === "detail" ? "d" + sheet.id : "e" + sheet.draft.id;
  // Beim Wechsel (andere Übung, Detail ↔ Bearbeiten) oben anfangen
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, [key]);
  if (!sheet) return null;

  const e = sheet.mode === "detail" ? exercises.find((x) => x.id === sheet.id) : null;
  if (sheet.mode === "detail" && !e) return null; // z. B. gerade gelöscht

  return (
    <div
      className="overlay"
      // Klick neben das Blatt schließt die Detailansicht (beim Bearbeiten nicht – sonst gehen Eingaben verloren)
      onClick={(ev) => ev.target === ev.currentTarget && sheet.mode === "detail" && setSheet(null)}
    >
      <div className="sheet" role="dialog" aria-modal="true" ref={ref}>
        {sheet.mode === "detail" ? (
          <ExerciseDetail key={e!.id} e={e!} />
        ) : (
          <ExerciseEdit key={sheet.draft.id} initial={sheet.draft} isNew={sheet.isNew} />
        )}
      </div>
    </div>
  );
}
