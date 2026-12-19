"use client";
// Trainingsplanung: Übersicht mit Einheiten, Programmen und Strukturvorlagen
import { useEffect, useRef, useState } from "react";
import { useData } from "@/lib/data";
import { useUI } from "@/lib/ui";
import {
  PlanProvider, bColor, calWeeks, fmtDate, progRange, slotsOf, today, totalMin, uid, usePlan,
  type Program, type Session,
} from "@/lib/plan";
import { clearDraft, listDrafts, type Draft } from "@/lib/draft";
import { SessionEdit, TimeBar, secColor } from "./SessionEdit";
import { BlockBar, ProgramEdit } from "./ProgramEdit";

type Tab = "sessions" | "programs" | "templates";
type Editing = ({ kind: "session"; draft: Session } | { kind: "program"; draft: Program }) & { isNew: boolean; restored?: boolean };

// Zeitpunkt der letzten Änderung, z. B. "19.12., 14:32 Uhr"
const fmtAt = (at: number) => new Date(at).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) + " Uhr";
const draftKind = (d: Draft) => (d.kind === "program" ? "Programm" : d.data.kind === "structure" ? "Vorlage" : "Einheit");

export function PlanPage() {
  return (
    <PlanProvider>
      <Plan />
    </PlanProvider>
  );
}

function newSession(kind: Session["kind"], tpl?: Session): Session {
  return {
    id: uid(),
    kind,
    name: kind === "structure" ? "Neue Vorlage" : tpl ? tpl.name.replace(/,.*$/, "") : "Neue Einheit",
    date: kind === "structure" ? "" : today(),
    team: "",
    duration: tpl?.duration || "",
    notes: "",
    sections: tpl
      ? tpl.sections.map((s) => ({ ...s, id: uid(), items: s.items.map((i) => ({ ...i, id: uid() })) }))
      : kind === "structure"
        ? []
        : [{ id: uid(), name: "Warm-up", minutes: "15", cat: "", items: [] }],
  };
}
function newProgram(): Program {
  return {
    id: uid(), name: "Neues Programm", team: "", start: today(), weeks: "8", notes: "",
    blocks: [{ id: uid(), name: "Block 1", goal: "", from: "1", to: "4", slots: [] }],
    pauses: [], weekNotes: {}, days: {},
  };
}

function Plan() {
  const { ready, error, sessions, programs } = usePlan();
  const { categories } = useData();
  const { ask } = useUI();
  const [tab, setTab] = useState<Tab>("sessions");
  const [editing, setEditing] = useState<Editing | null>(null);

  const [drafts, setDrafts] = useState<Draft[]>(() => (typeof window === "undefined" ? [] : listDrafts()));

  // Zurückwischen: Beim Öffnen kommt ein eigener Schritt in den Browserverlauf. „Zurück“ verlässt dann
  // nicht mehr die Seite, sondern ruft im Editor dieselbe Funktion auf wie der Zurück-Knopf.
  const backRef = useRef<(() => void) | null>(null);
  const inEditor = useRef(false);
  const pushStep = () => window.history.pushState(null, "", window.location.href);
  useEffect(() => {
    const onPop = () => {
      if (!inEditor.current) return;
      pushStep(); // im Editor bleiben, bis klar ist, was mit den Änderungen passiert
      backRef.current?.();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const show = (e: Editing) => {
    if (!inEditor.current) pushStep();
    inEditor.current = true;
    setEditing(e);
    window.scrollTo(0, 0);
  };
  const close = (t: Tab) => {
    setTab(t);
    setEditing(null);
    setDrafts(listDrafts());
    if (inEditor.current) {
      inEditor.current = false;
      window.history.back(); // den eigenen Schritt wieder entfernen
    }
  };

  const exists = (d: Draft) => (d.kind === "program" ? programs : sessions).some((x) => x.id === d.data.id);
  const resume = (d: Draft) =>
    show(d.kind === "program" ? { kind: "program", draft: d.data, isNew: !exists(d), restored: true } : { kind: "session", draft: d.data, isNew: !exists(d), restored: true });

  // Öffnen: Gibt es dazu einen nicht gespeicherten Entwurf, erst fragen
  async function open(e: Editing) {
    const d = listDrafts().find((x) => x.data.id === e.draft.id);
    if (!d) return show(e);
    const r = await ask<string | null>("Nicht gespeicherter Entwurf", <p>Zu „{e.draft.name}“ gibt es Änderungen vom {fmtAt(d.at)}, die noch nicht gespeichert sind.</p>, [
      { label: "Abbrechen", value: null },
      { label: "Entwurf verwerfen", value: "drop" },
      { label: "Weiter bearbeiten", value: "go", cls: "pri" },
    ]);
    if (r === "go") resume(d);
    if (r === "drop") {
      clearDraft(d.data.id);
      setDrafts(listDrafts());
      show(e);
    }
  }
  async function dropDraft(d: Draft) {
    const ok = await ask<boolean>("Entwurf verwerfen?", <p>Die nicht gespeicherten Änderungen an „{d.data.name}“ gehen verloren.{exists(d) && " Die gespeicherte Fassung bleibt erhalten."}</p>, [
      { label: "Abbrechen", value: false },
      { label: "Verwerfen", value: true, cls: "pri" },
    ]);
    if (!ok) return;
    clearDraft(d.data.id);
    setDrafts(listDrafts());
  }

  if (!ready) return <section className="tv pv"><h2>Trainingsplanung</h2><p>Lädt …</p></section>;
  if (editing?.kind === "session")
    return (
      <SessionEdit
        key={editing.draft.id}
        initial={editing.draft}
        isNew={editing.isNew}
        restored={!!editing.restored}
        backRef={backRef}
        onClose={() => close(editing.draft.kind === "structure" ? "templates" : "sessions")}
      />
    );
  if (editing?.kind === "program")
    return (
      <ProgramEdit
        key={editing.draft.id}
        initial={editing.draft}
        isNew={editing.isNew}
        restored={!!editing.restored}
        backRef={backRef}
        onClose={() => close("programs")}
        onEditSession={(s) => open({ kind: "session", draft: structuredClone(s), isNew: false })}
      />
    );

  async function createSession() {
    const tpls = sessions.filter((s) => s.kind === "structure");
    if (!tpls.length) return open({ kind: "session", draft: newSession("session"), isNew: true });
    let chosen = "";
    const ok = await ask<boolean>(
      "Neue Einheit",
      <>
        <p>Mit einer Strukturvorlage starten oder leer?</p>
        <select defaultValue="" onChange={(e) => (chosen = e.target.value)}>
          <option value="">Leere Einheit</option>
          {tpls.map((s) => <option key={s.id} value={s.id}>{s.name} ({totalMin(s)} min)</option>)}
        </select>
      </>,
      [
        { label: "Abbrechen", value: false },
        { label: "Anlegen", read: () => true, cls: "pri" },
      ],
    );
    if (ok) open({ kind: "session", draft: newSession("session", tpls.find((t) => t.id === chosen)), isNew: true });
  }

  const isT = tab === "templates";
  const isP = tab === "programs";
  const list = sessions
    .filter((s) => (s.kind === "structure") === isT)
    .sort((a, b) => (isT ? a.name.localeCompare(b.name, "de") : (b.date || "").localeCompare(a.date || "")));

  return (
    <section className="tv pv">
      <div className="ptop">
        <h2>Trainingsplanung</h2>
        <div className="acts">
          {isT && <button className="btn" onClick={() => open({ kind: "session", draft: newSession("structure"), isNew: true })}>+ Neue Vorlage</button>}
          {isP ? (
            <button className="btn pri" onClick={() => open({ kind: "program", draft: newProgram(), isNew: true })}>+ Neues Programm</button>
          ) : (
            <button className="btn pri" onClick={createSession}>+ Neue Einheit</button>
          )}
        </div>
      </div>
      {error && <div className="note" style={{ marginTop: 12 }}>{error}</div>}
      {drafts.map((d) => (
        <div className="note draft" key={d.data.id}>
          <span><b>Nicht gespeichert:</b> {draftKind(d)} „{d.data.name || "Ohne Namen"}“ · zuletzt geändert {fmtAt(d.at)}</span>
          <div className="acts">
            <button className="btn sm" onClick={() => dropDraft(d)}>Verwerfen</button>
            <button className="btn pri sm" onClick={() => resume(d)}>Weiter bearbeiten</button>
          </div>
        </div>
      ))}
      <div className="chips" style={{ margin: "14px 0 18px" }}>
        <button className={`chip ${tab === "sessions" ? "on" : ""}`} onClick={() => setTab("sessions")}>Einheiten</button>
        <button className={`chip ${isP ? "on" : ""}`} onClick={() => setTab("programs")}>Programme</button>
        <button className={`chip ${isT ? "on" : ""}`} onClick={() => setTab("templates")}>Strukturvorlagen</button>
      </div>

      {isP ? (
        <div className="plist">
          {programs.length ? (
            [...programs].sort((a, b) => (b.start || "").localeCompare(a.start || "")).map((p) => {
              const n = calWeeks(p).reduce((a, x) => a + (x.pause ? 0 : slotsOf(p, x.pw!).length), 0);
              return (
                <button className="pcard" key={p.id} onClick={() => open({ kind: "program", draft: structuredClone(p), isNew: false })}>
                  <div className="ct">{progRange(p) || "Ohne Startdatum"}{p.team && " · " + p.team}</div>
                  <h3>{p.name || "Ohne Namen"}</h3>
                  <BlockBar p={p} />
                  <div className="lg">
                    {p.blocks.map((b) => (
                      <span key={b.id}><i className="dot" style={{ background: bColor(p, b) }} />{b.name || "Block"} · W{+b.from || "?"}–{+b.to || "?"}</span>
                    ))}
                  </div>
                  <div className="ct">{+p.weeks || 0} Wochen · {n} Einheiten</div>
                </button>
              );
            })
          ) : (
            <div className="empty" style={{ gridColumn: "1/-1" }}>Noch keine Programme. Lege mit „+ Neues Programm“ das erste an.</div>
          )}
        </div>
      ) : (
        <div className="plist">
          {list.length ? (
            list.map((s) => (
              <button className="pcard" key={s.id} onClick={() => open({ kind: "session", draft: structuredClone(s), isNew: false })}>
                <div className="ct">{isT ? "Strukturvorlage" : fmtDate(s.date)}{s.team && " · " + s.team}</div>
                <h3>{s.name || "Ohne Namen"}</h3>
                <TimeBar s={s} />
                <div className="lg">
                  {s.sections.map((x) => (
                    <span key={x.id}><i className="dot" style={{ background: secColor(categories, x.cat) }} />{x.name} {+x.minutes || 0} min</span>
                  ))}
                </div>
                <div className="ct">{totalMin(s)} min · {s.sections.reduce((a, x) => a + x.items.length, 0)} Übungen</div>
              </button>
            ))
          ) : (
            <div className="empty" style={{ gridColumn: "1/-1" }}>
              {isT ? "Noch keine Strukturvorlagen. Lege eine an oder speichere eine Einheit „Als Vorlage“." : "Noch keine Einheiten. Lege mit „+ Neue Einheit“ die erste an."}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
