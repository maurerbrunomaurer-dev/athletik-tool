"use client";
// Trainingsplanung: Übersicht mit Einheiten, Programmen und Strukturvorlagen
import { useState } from "react";
import { useData } from "@/lib/data";
import { useUI } from "@/lib/ui";
import {
  PlanProvider, bColor, calWeeks, fmtDate, progRange, slotsOf, today, totalMin, uid, usePlan,
  type Program, type Session,
} from "@/lib/plan";
import { SessionEdit, TimeBar, secColor } from "./SessionEdit";
import { BlockBar, ProgramEdit } from "./ProgramEdit";

type Tab = "sessions" | "programs" | "templates";
type Editing = { kind: "session"; draft: Session; isNew: boolean } | { kind: "program"; draft: Program; isNew: boolean } | null;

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
  const [editing, setEditing] = useState<Editing>(null);

  const open = (e: Editing) => {
    setEditing(e);
    window.scrollTo(0, 0);
  };

  if (!ready) return <section className="tv pv"><h2>Trainingsplanung</h2><p>Lädt …</p></section>;
  if (editing?.kind === "session")
    return (
      <SessionEdit
        key={editing.draft.id}
        initial={editing.draft}
        isNew={editing.isNew}
        onClose={() => {
          setTab(editing.draft.kind === "structure" ? "templates" : "sessions");
          setEditing(null);
        }}
      />
    );
  if (editing?.kind === "program")
    return (
      <ProgramEdit
        key={editing.draft.id}
        initial={editing.draft}
        isNew={editing.isNew}
        onClose={() => {
          setTab("programs");
          setEditing(null);
        }}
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
