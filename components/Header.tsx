"use client";
// Kopfzeile mit Titel, Navigation, Export und "+ Übung"
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useData } from "@/lib/data";
import { nUebungen, useUI } from "@/lib/ui";
import { blankExercise } from "@/lib/types";

export function Header() {
  const path = usePathname();
  const data = useData();
  const { setSheet } = useUI();
  const total = data.exercises.filter((e) => !e.archived).length;

  // Alles als JSON-Datei herunterladen (Sicherung)
  function exportJson() {
    const body = JSON.stringify(
      { exportedAt: new Date().toISOString(), categories: data.categories, tagGroups: data.groups, collections: data.collections, exercises: data.exercises },
      null,
      2,
    );
    const url = URL.createObjectURL(new Blob([body], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "uebungsbibliothek-export.json" });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <header className="top">
      <div>
        <h1>Übungsbibliothek</h1>
        <p>{data.ready ? `${nUebungen(total)} · Kategorien, Tags und Medien` : "Lädt Übungen …"}</p>
      </div>
      <nav className="nav">
        <Link href="/" className={path === "/" ? "on" : ""}>Bibliothek</Link>
        <Link href="/planung" className={path === "/planung" ? "on" : ""}>
          Trainingsplanung<span className="soon">bald</span>
        </Link>
        <Link href="/tags" className={path === "/tags" ? "on" : ""}>Tags verwalten</Link>
        <button className="btn" onClick={exportJson} disabled={!data.ready}>Export (JSON)</button>
        {path !== "/planung" && (
          <button className="btn pri" onClick={() => setSheet({ mode: "edit", draft: blankExercise(), isNew: true })} disabled={!data.ready}>
            + Übung
          </button>
        )}
      </nav>
    </header>
  );
}
