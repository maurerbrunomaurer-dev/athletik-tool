"use client";
// Einheit bzw. Strukturvorlage bearbeiten: Abschnitte mit Minuten und Farbe, Übungen mit eigener Dosierung
import { useEffect, useState, type RefObject } from "react";
import { useData } from "@/lib/data";
import { hueOf, useUI } from "@/lib/ui";
import { DOSE } from "@/lib/types";
import { deleteSession, saveSession, today, totalMin, uid, usePlan, type Item, type Section, type Session } from "@/lib/plan";
import { clearDraft, useDraft } from "@/lib/draft";
import { sessionPdf } from "@/lib/pdf";
import { SortableList } from "@/components/Sortable";
import { ExercisePicker } from "./ExercisePicker";
import { DRAG_TYPE, LibrarySidebar } from "./LibrarySidebar";
import type { Exercise } from "@/lib/types";

// Zeitbalken: Abschnitte als farbige Streifen nach Minuten
export function TimeBar({ s }: { s: Session }) {
  const { categories } = useData();
  const t = totalMin(s);
  if (!t) return <div className="tbar" />;
  return (
    <div className="tbar">
      {s.sections.map((x) => (
        <span key={x.id} style={{ width: `${((+x.minutes || 0) / t) * 100}%`, background: secColor(categories, x.cat) }} />
      ))}
    </div>
  );
}
export const secColor = (categories: ReturnType<typeof useData>["categories"], cat: string) =>
  cat && categories.some((c) => c.id === cat) ? hueOf(categories, cat) : "#8a939b";

const num = (v: string) => v.replace(/\D/g, "");

export function SessionEdit({ initial, isNew, restored, backRef, onClose }: {
  initial: Session;
  isNew: boolean;
  restored: boolean; // aus einem Entwurf geöffnet → noch nicht gespeichert
  backRef: RefObject<(() => void) | null>; // wird beim Zurückwischen im Browser aufgerufen
  onClose: () => void;
}) {
  const { categories, exercises } = useData();
  const { programs, reload } = usePlan();
  const { toast, ask, setSheet } = useUI();
  const [d, setD] = useState<Session>(initial);
  const [dirty, setDirty] = useState(isNew || restored);
  const [persisted, setPersisted] = useState(!isNew);
  const [pick, setPick] = useState<string | null>(null); // Abschnitt, für den gerade Übungen ausgewählt werden
  const [busy, setBusy] = useState(false);
  const current = useDraft("session", d, initial, dirty); // sichert jede Änderung im Browser
  const isT = d.kind === "structure";
  // Seitenleiste mit der Bibliothek (Mac): Ein/Aus wird im Browser gemerkt
  const [showLib, setShowLib] = useState(() => typeof window === "undefined" || localStorage.getItem("planLib") !== "aus");
  const [target, setTarget] = useState(""); // Abschnitt für "+" in der Seitenleiste
  const [dropSec, setDropSec] = useState(""); // Abschnitt, über dem gerade gezogen wird
  const [dropItem, setDropItem] = useState(""); // Übung, vor der eingefügt würde
  const toggleLib = (on: boolean) => {
    setShowLib(on);
    localStorage.setItem("planLib", on ? "an" : "aus");
  };

  // Warnung beim Schließen des Tabs mit ungespeicherten Änderungen
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const change = (fn: (x: Session) => Session) => {
    setD((x) => fn(structuredClone(x)));
    setDirty(true);
  };
  const setSec = (sid: string, patch: Partial<Section>) => change((x) => ({ ...x, sections: x.sections.map((s) => (s.id === sid ? { ...s, ...patch } : s)) }));
  const setItem = (sid: string, iid: string, patch: Partial<Item>) =>
    change((x) => ({ ...x, sections: x.sections.map((s) => (s.id === sid ? { ...s, items: s.items.map((i) => (i.id === iid ? { ...i, ...patch } : i)) } : s)) }));

  // Übung aus der Bibliothek in einen Abschnitt einfügen (am Ende oder vor einer bestimmten Übung)
  function addExercise(secId: string, e: Exercise, beforeId?: string) {
    const f = e.fields;
    const item: Item = { id: uid(), exId: e.id, sets: f.sets, amount: f.amount, unit: f.doseUnit, rest: f.rest, note: "" };
    change((x) => ({
      ...x,
      sections: x.sections.map((sec) => {
        if (sec.id !== secId) return sec;
        const i = beforeId ? sec.items.findIndex((it) => it.id === beforeId) : -1;
        const items = [...sec.items];
        items.splice(i >= 0 ? i : items.length, 0, item);
        return { ...sec, items };
      }),
    }));
    setTarget(secId);
    toast(`„${e.name}“ hinzugefügt.`);
  }
  // Drop aus der Seitenleiste
  function onDrop(ev: React.DragEvent, secId: string, beforeId?: string) {
    const exId = ev.dataTransfer.getData(DRAG_TYPE);
    setDropSec("");
    setDropItem("");
    if (!exId) return;
    ev.preventDefault();
    ev.stopPropagation();
    const e = exercises.find((o) => o.id === exId);
    if (e) addExercise(secId, e, beforeId);
  }
  const acceptDrag = (ev: React.DragEvent) => ev.dataTransfer.types.includes(DRAG_TYPE);

  async function save() {
    if (!d.name.trim()) {
      toast("Bitte einen Namen eingeben.");
      return false;
    }
    setBusy(true);
    try {
      await saveSession(d);
      await reload();
      setPersisted(true);
      // Wurde während des Speicherns weitergetippt, bleibt der Entwurf bestehen
      if (current.current === d) {
        setDirty(false);
        clearDraft(d.id);
      }
      toast("Gespeichert.");
      return true;
    } catch (err) {
      console.error(err);
      toast("Speichern fehlgeschlagen.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function back() {
    if (dirty) {
      const r = await ask<string | null>("Ungespeicherte Änderungen", <p>Möchtest du die Änderungen an „{d.name}“ speichern?</p>, [
        { label: "Abbrechen", value: null },
        { label: "Verwerfen", value: "drop" },
        { label: "Speichern", value: "save", cls: "pri" },
      ]);
      if (!r) return;
      if (r === "save" && !(await save())) return;
      if (r === "drop") clearDraft(d.id);
    }
    onClose();
  }
  // Zurückwischen im Browser macht dasselbe wie der Knopf „← Alle Einheiten“
  useEffect(() => {
    backRef.current = back;
    return () => {
      backRef.current = null;
    };
  });

  function duplicate() {
    const c = structuredClone(d);
    c.id = uid();
    c.name = c.name + " (Kopie)";
    c.sections = c.sections.map((s) => ({ ...s, id: uid(), items: s.items.map((i) => ({ ...i, id: uid() })) }));
    if (c.kind === "session") c.date = today();
    setD(c);
    setDirty(true);
    setPersisted(false);
    window.scrollTo(0, 0);
    toast("Kopie erstellt – noch nicht gespeichert.");
  }

  async function toTemplate() {
    let name = d.name + (d.duration ? `, ${d.duration} min` : "");
    const mode = await ask<string | null>(
      "Als Strukturvorlage speichern",
      <>
        <p>Die Abschnitte mit ihren Minuten werden zur Vorlage. Sollen die Übungen mit übernommen werden?</p>
        <input defaultValue={name} onChange={(e) => (name = e.target.value)} />
      </>,
      [
        { label: "Abbrechen", value: null },
        { label: "Nur Struktur", value: "s" },
        { label: "Mit Übungen", value: "e", cls: "pri" },
      ],
    );
    if (!mode) return;
    const t: Session = {
      ...structuredClone(d),
      id: uid(),
      kind: "structure",
      name: name.trim() || d.name,
      date: "",
      team: "",
      notes: "",
      sections: d.sections.map((s) => ({ ...s, id: uid(), items: mode === "s" ? [] : s.items.map((i) => ({ ...i, id: uid() })) })),
    };
    try {
      await saveSession(t);
      await reload();
      toast("Vorlage gespeichert.");
    } catch {
      toast("Speichern fehlgeschlagen.");
    }
  }

  async function remove() {
    const used = programs.filter((p) => p.blocks.some((b) => b.slots.some((s) => s.sessionId === d.id)));
    const ok = await ask<boolean>(
      `${isT ? "Vorlage" : "Einheit"} löschen?`,
      <p>
        „{d.name}“ wird endgültig gelöscht. Die Übungen in der Bibliothek bleiben erhalten.
        {used.length > 0 && <> <b>Achtung:</b> Die Einheit ist in {used.map((p) => p.name).join(", ")} eingeplant und fehlt dort danach.</>}
      </p>,
      [
        { label: "Abbrechen", value: false },
        { label: "Löschen", value: true, cls: "pri" },
      ],
    );
    if (!ok) return;
    try {
      await deleteSession(d.id);
      clearDraft(d.id);
      await reload();
      toast("Gelöscht.");
      onClose();
    } catch {
      toast("Löschen fehlgeschlagen.");
    }
  }

  async function removeSection(sec: Section) {
    if (sec.items.length) {
      const ok = await ask<boolean>("Abschnitt löschen?", <p>„{sec.name}“ enthält {sec.items.length} Übungen.</p>, [
        { label: "Abbrechen", value: false },
        { label: "Löschen", value: true, cls: "pri" },
      ]);
      if (!ok) return;
    }
    change((x) => ({ ...x, sections: x.sections.filter((s) => s.id !== sec.id) }));
  }

  const tm = totalMin(d);
  const dur = +d.duration || 0;
  const picking = d.sections.find((s) => s.id === pick);

  return (
    <div className={`plan-split ${showLib ? "lib" : ""}`}>
    <section className="tv pv">
      <div className="ptop">
        <button className="btn ghost" onClick={back}>← Alle {isT ? "Vorlagen" : "Einheiten"}</button>
        <div className="acts">
          {!showLib && <button className="btn sm wideonly" onClick={() => toggleLib(true)}>Bibliothek einblenden</button>}
          {persisted && (
            <>
              <button className="btn sm" onClick={() => sessionPdf(d, categories, exercises).catch(() => toast("PDF konnte nicht erstellt werden."))}>PDF</button>
              <button className="btn sm" onClick={duplicate}>Duplizieren</button>
              {!isT && <button className="btn sm" onClick={toTemplate}>Als Vorlage</button>}
              <button className="btn sm warn" onClick={remove}>Löschen</button>
            </>
          )}
          <button className="btn pri" onClick={save} disabled={busy}>{dirty ? "Speichern" : "Gespeichert ✓"}</button>
        </div>
      </div>

      <div className="form" style={{ margin: "18px 0 22px" }}>
        <label>
          <span>{isT ? "Name der Vorlage" : "Name der Einheit"}</span>
          <input value={d.name} onChange={(e) => change((x) => ({ ...x, name: e.target.value }))} style={{ fontSize: 20, fontWeight: 600 }} />
        </label>
        <div className="f3">
          {!isT && (
            <>
              <label><span>Datum</span><input type="date" value={d.date} onChange={(e) => change((x) => ({ ...x, date: e.target.value }))} /></label>
              <label><span>Team / Gruppe</span><input value={d.team} placeholder="z. B. U14" onChange={(e) => change((x) => ({ ...x, team: e.target.value }))} /></label>
            </>
          )}
          <label><span>Geplante Dauer (min)</span><input inputMode="numeric" value={d.duration} onChange={(e) => change((x) => ({ ...x, duration: num(e.target.value) }))} /></label>
        </div>
        <div>
          <TimeBar s={d} />
          <div className="ct" style={{ marginTop: 6 }}>
            {tm} min verplant{dur ? ` von ${dur} min` : ""}
            {dur > 0 && tm > dur && <> · <b style={{ color: "var(--acc)" }}>{tm - dur} min zu viel</b></>}
            {dur > 0 && tm < dur && ` · noch ${dur - tm} min frei`}
          </div>
        </div>
      </div>

      <SortableList
        items={d.sections}
        className="psec"
        rowStyle={(x) => ({ borderLeftColor: secColor(categories, x.cat) })}
        rowClass={(x) => (dropSec === x.id ? "drop" : "")}
        onReorder={(ids) => change((x) => ({ ...x, sections: ids.map((id) => x.sections.find((s) => s.id === id)!) }))}
      >
        {(x, t) => (
          <div
            onDragOver={(ev) => { if (acceptDrag(ev)) { ev.preventDefault(); ev.dataTransfer.dropEffect = "copy"; if (dropSec !== x.id) setDropSec(x.id); } }}
            onDragLeave={(ev) => { if (!ev.currentTarget.contains(ev.relatedTarget as Node)) { setDropSec(""); setDropItem(""); } }}
            onDrop={(ev) => onDrop(ev, x.id)}
            onFocus={() => setTarget(x.id)}
          >
            <div className="shead">
              <input className="sname" value={x.name} aria-label="Name des Abschnitts" onChange={(e) => setSec(x.id, { name: e.target.value })} />
              <label className="mins">
                <input inputMode="numeric" value={x.minutes} aria-label="Minuten" onChange={(e) => setSec(x.id, { minutes: num(e.target.value) })} />
                <span>min</span>
              </label>
              <select value={x.cat} aria-label="Kategorie" onChange={(e) => setSec(x.id, { cat: e.target.value })}>
                <option value="">Kategorie (Farbe & Filter)</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <div className="va">
                {t.grip}
                {t.up}
                {t.down}
                <button className="btn sm warn" onClick={() => removeSection(x)} aria-label="Abschnitt löschen">✕</button>
              </div>
            </div>
            <SortableList
              items={x.items}
              className="pitem"
              rowClass={(it) => (dropItem === it.id ? "dropbefore" : "")}
              onReorder={(ids) => setSec(x.id, { items: ids.map((id) => x.items.find((i) => i.id === id)!) })}
            >
              {(it, ti) => {
                const e = exercises.find((o) => o.id === it.exId);
                return (
                  <div
                    onDragOver={(ev) => { if (acceptDrag(ev)) { ev.preventDefault(); if (dropItem !== it.id) setDropItem(it.id); } }}
                    onDrop={(ev) => onDrop(ev, x.id, it.id)}
                  >
                    <div className="pih">
                      <a className="pin" onClick={() => e && setSheet({ mode: "detail", id: e.id })}>{e ? e.name : "Gelöschte Übung"}{e?.archived ? " (archiviert)" : ""}</a>
                      <div className="va">
                        {ti.grip}
                        {ti.up}
                        {ti.down}
                        <button className="btn sm warn" aria-label="Entfernen" onClick={() => setSec(x.id, { items: x.items.filter((i) => i.id !== it.id) })}>✕</button>
                      </div>
                    </div>
                    <div className="dose">
                      <label><span>Sätze</span><input value={it.sets} onChange={(ev) => setItem(x.id, it.id, { sets: ev.target.value })} /></label>
                      <label><span>Menge</span><input value={it.amount} onChange={(ev) => setItem(x.id, it.id, { amount: ev.target.value })} /></label>
                      <label>
                        <span>Einheit</span>
                        <select value={it.unit} onChange={(ev) => setItem(x.id, it.id, { unit: ev.target.value })}>
                          <option value="">–</option>
                          {DOSE.map((u) => <option key={u} value={u}>{u}</option>)}
                        </select>
                      </label>
                      <label><span>Pause</span><input value={it.rest} onChange={(ev) => setItem(x.id, it.id, { rest: ev.target.value })} /></label>
                      <label className="wide"><span>Notiz</span><input value={it.note} placeholder="z. B. Fokus Landung" onChange={(ev) => setItem(x.id, it.id, { note: ev.target.value })} /></label>
                    </div>
                  </div>
                );
              }}
            </SortableList>
            <button className="btn sm" onClick={() => setPick(x.id)}>+ Übung</button>
            {!x.items.length && <span className="ct wideonly" style={{ marginLeft: 10 }}>oder Übungen aus der Bibliothek hierher ziehen</span>}
          </div>
        )}
      </SortableList>

      <button className="btn" onClick={() => change((x) => ({ ...x, sections: [...x.sections, { id: uid(), name: "Neuer Abschnitt", minutes: "10", cat: "", items: [] }] }))}>+ Abschnitt</button>
      <label style={{ display: "block", marginTop: 22 }}>
        <span className="ct">Notizen zur {isT ? "Vorlage" : "Einheit"}</span>
        <textarea value={d.notes} onChange={(e) => change((x) => ({ ...x, notes: e.target.value }))} />
      </label>

      {picking && (
        <ExercisePicker
          sectionName={picking.name}
          startCat={picking.cat}
          inSection={picking.items.map((i) => i.exId)}
          onClose={() => setPick(null)}
          onAdd={(e) => addExercise(picking.id, e)}
        />
      )}
    </section>
    {showLib && (
      <LibrarySidebar sections={d.sections} target={target} setTarget={setTarget} onAdd={(sid, e) => addExercise(sid, e)} onClose={() => toggleLib(false)} />
    )}
    </div>
  );
}
