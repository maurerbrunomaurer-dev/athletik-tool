"use client";
// Bibliothek als Seitenleiste neben der Einheit (Mac/großer Bildschirm):
// Übungen per Drag & Drop in einen Abschnitt ziehen oder mit "+" zum gewählten Abschnitt hinzufügen.
import { useState } from "react";
import { useData } from "@/lib/data";
import { haystack, hueOf, subName, useUI } from "@/lib/ui";
import { doseTxt, type Section } from "@/lib/plan";
import type { Exercise } from "@/lib/types";

// Name des Datenformats beim Ziehen (damit nur unsere Übungen als Drop akzeptiert werden)
export const DRAG_TYPE = "application/x-athletik-exercise";

export function LibrarySidebar({ sections, target, setTarget, onAdd, onClose }: {
  sections: Section[];
  target: string; // Abschnitt, in den "+" einfügt
  setTarget: (id: string) => void;
  onAdd: (secId: string, e: Exercise) => void;
  onClose: () => void;
}) {
  const { categories, groups, exercises } = useData();
  const { setSheet } = useUI();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [sub, setSub] = useState("");
  const [fav, setFav] = useState(false);

  const c = categories.find((x) => x.id === cat);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = exercises
    .filter((e) => !e.archived && (!cat || e.cat === cat) && (!sub || e.sub === sub) && (!fav || e.fav))
    .filter((e) => !words.length || words.every((w) => haystack(categories, groups, e).includes(w)))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
  const targetSec = sections.find((s) => s.id === target) ?? sections[sections.length - 1];

  return (
    <aside className="libside">
      <div className="libside-top">
        <h3>Bibliothek</h3>
        <button className="btn sm ghost" onClick={onClose}>Ausblenden</button>
      </div>
      <p className="ct" style={{ margin: "0 0 10px" }}>Übungen in einen Abschnitt ziehen – oder mit „+“ hinzufügen zu:</p>
      <select value={targetSec?.id ?? ""} onChange={(e) => setTarget(e.target.value)} disabled={!sections.length}>
        {sections.length ? sections.map((s) => <option key={s.id} value={s.id}>{s.name || "Abschnitt"}</option>) : <option value="">Erst einen Abschnitt anlegen</option>}
      </select>
      <input type="search" placeholder="Suchen: Name, Synonym, Tag …" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginTop: 10 }} />
      <div className="chips" style={{ margin: "10px 0 6px" }}>
        <button className={`chip ${cat ? "" : "on"}`} onClick={() => { setCat(""); setSub(""); }}>Alle</button>
        {categories.filter((x) => !x.archived).map((x) => (
          <button key={x.id} className={`chip ${cat === x.id ? "on" : ""}`} onClick={() => { setCat(cat === x.id ? "" : x.id); setSub(""); }}>
            <span className="dot" style={{ background: hueOf(categories, x.id) }} />
            {x.name}
          </button>
        ))}
        <button className={`chip ${fav ? "on" : ""}`} onClick={() => setFav(!fav)}>★</button>
      </div>
      {c && (
        <div className="chips" style={{ marginBottom: 6 }}>
          {c.values.filter((v) => !v.archived).map((v) => (
            <button key={v.id} className={`chip ${sub === v.id ? "on" : ""}`} onClick={() => setSub(sub === v.id ? "" : v.id)}>{v.name}</button>
          ))}
        </div>
      )}
      <div className="count" style={{ margin: "4px 0 6px" }}>{list.length} Übungen</div>
      <div className="liblist">
        {list.map((e) => {
          const dose = doseTxt({ sets: e.fields.sets, amount: e.fields.amount, unit: e.fields.doseUnit });
          return (
            <div
              key={e.id}
              className="librow"
              draggable
              onDragStart={(ev) => {
                ev.dataTransfer.setData(DRAG_TYPE, e.id);
                ev.dataTransfer.setData("text/plain", e.name);
                ev.dataTransfer.effectAllowed = "copy";
              }}
              title="In einen Abschnitt ziehen"
            >
              <span className="dot" style={{ background: hueOf(categories, e.cat) }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <a className="nm" onClick={() => setSheet({ mode: "detail", id: e.id })}>{e.name}</a>
                <div className="ct">
                  {e.sub ? subName(categories, e.cat, e.sub) : categories.find((x) => x.id === e.cat)?.name}
                  {dose && " · " + dose}
                </div>
              </div>
              <button className="btn sm" disabled={!targetSec} onClick={() => targetSec && onAdd(targetSec.id, e)} aria-label={`Zu ${targetSec?.name ?? ""} hinzufügen`}>+</button>
            </div>
          );
        })}
        {!list.length && <div className="empty">Keine passende Übung.</div>}
      </div>
    </aside>
  );
}
