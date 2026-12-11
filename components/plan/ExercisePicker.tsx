"use client";
// Seitenblatt "Übung hinzufügen": Bibliothek mit Suche, Kategorie, Unterkategorie und Favoriten
import { useEffect, useRef, useState } from "react";
import { useData } from "@/lib/data";
import { haystack, hueOf, subName } from "@/lib/ui";
import { doseTxt } from "@/lib/plan";
import type { Exercise } from "@/lib/types";

export function ExercisePicker({ sectionName, startCat, inSection, onAdd, onClose }: {
  sectionName: string;
  startCat: string; // Kategorie des Abschnitts als Startfilter
  inSection: string[]; // Übungs-IDs, die schon im Abschnitt sind
  onAdd: (e: Exercise) => void;
  onClose: () => void;
}) {
  const { categories, groups, exercises } = useData();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState(startCat);
  const [sub, setSub] = useState("");
  const [fav, setFav] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const c = categories.find((x) => x.id === cat);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = exercises
    .filter((e) => !e.archived && (!cat || e.cat === cat) && (!sub || e.sub === sub) && (!fav || e.fav))
    .filter((e) => !words.length || words.every((w) => haystack(categories, groups, e).includes(w)))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));

  return (
    <div className="overlay" onClick={(ev) => ev.target === ev.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true">
        <div className="sh-top">
          <div>
            <b>Übung hinzufügen</b>
            <div className="ct">zu „{sectionName}“</div>
          </div>
          <div className="acts">
            <button className="btn pri" onClick={onClose}>Fertig</button>
          </div>
        </div>
        <div className="sh-bd">
          <input ref={input} type="search" placeholder="Suchen: Name, Synonym, Tag …" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="chips" style={{ margin: "12px 0 8px" }}>
            <button className={`chip ${cat ? "" : "on"}`} onClick={() => { setCat(""); setSub(""); }}>Alle</button>
            {categories.filter((x) => !x.archived).map((x) => (
              <button key={x.id} className={`chip ${cat === x.id ? "on" : ""}`} onClick={() => { setCat(x.id); setSub(""); }}>
                <span className="dot" style={{ background: hueOf(categories, x.id) }} />
                {x.name}
              </button>
            ))}
            <button className={`chip ${fav ? "on" : ""}`} onClick={() => setFav(!fav)}>★ Favoriten</button>
          </div>
          {c && (
            <div className="chips" style={{ marginBottom: 12 }}>
              {c.values.filter((v) => !v.archived).map((v) => (
                <button key={v.id} className={`chip ${sub === v.id ? "on" : ""}`} onClick={() => setSub(sub === v.id ? "" : v.id)}>{v.name}</button>
              ))}
            </div>
          )}
          {list.length ? (
            list.map((e) => {
              const dose = doseTxt({ sets: e.fields.sets, amount: e.fields.amount, unit: e.fields.doseUnit });
              const already = inSection.includes(e.id);
              return (
                <div className="pkrow" key={e.id}>
                  <span className="dot" style={{ background: hueOf(categories, e.cat) }} />
                  <div style={{ flex: 1 }}>
                    <div className="nm">{e.name}</div>
                    <div className="ct">
                      {categories.find((x) => x.id === e.cat)?.name}
                      {e.sub && " › " + subName(categories, e.cat, e.sub)}
                      {dose && " · " + dose}
                    </div>
                  </div>
                  <button className={`btn sm ${already ? "" : "pri"}`} onClick={() => onAdd(e)}>{already ? "✓ Nochmal" : "+ Hinzufügen"}</button>
                </div>
              );
            })
          ) : (
            <div className="empty">Keine passende Übung.</div>
          )}
        </div>
      </div>
    </div>
  );
}
