"use client";
// Programm bearbeiten: Blöcke mit Wochenmuster, Wochenplan mit Daten, Status und Notiz pro Tag
import { useEffect, useState, type RefObject } from "react";
import { useData } from "@/lib/data";
import { useUI } from "@/lib/ui";
import {
  STATUS, WD, addDays, bColor, blocksOf, calWeeks, dShort, dayKey, deleteProgram, monday, progRange, saveProgram, slotsOf, totalMin, uid, usePlan,
  type Block, type DayStatus, type Program, type Session,
} from "@/lib/plan";
import { clearDraft, useDraft } from "@/lib/draft";
import { programPdf } from "@/lib/pdf";
import { TimeBar, secColor } from "./SessionEdit";

const num = (v: string) => v.replace(/\D/g, "");

// Farbiger Balken über alle Kalenderwochen (Block-Farbe, Pausen grau)
export function BlockBar({ p }: { p: Program }) {
  const w = calWeeks(p);
  if (!w.length) return <div className="tbar" />;
  return (
    <div className="tbar">
      {w.map((x) => {
        if (x.pause) return <span key={x.cw} style={{ flex: 1, background: "var(--chip)" }} />;
        const b = blocksOf(p, x.pw!)[0];
        return <span key={x.cw} style={{ flex: 1, background: b ? bColor(p, b) : "var(--line)" }} />;
      })}
    </div>
  );
}

// Seitenblatt: eine eingeplante Einheit ansehen
function SessionView({ s, onClose, onEdit }: { s: Session | undefined; onClose: () => void; onEdit: (s: Session) => void }) {
  const { categories, exercises } = useData();
  const { setSheet } = useUI();
  return (
    <div className="overlay" onClick={(ev) => ev.target === ev.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true">
        <div className="sh-top">
          <button className="btn ghost" onClick={onClose}>← Zurück</button>
          {s && <div className="acts"><button className="btn pri sm" onClick={() => onEdit(s)}>Einheit bearbeiten</button></div>}
        </div>
        <div className="sh-bd">
          {!s ? (
            <p>Diese Einheit gibt es nicht mehr.</p>
          ) : (
            <>
              <div className="ct">{totalMin(s)} min · gilt überall, wo sie im Plan steht</div>
              <h2 style={{ fontSize: 32, margin: "4px 0 12px" }}>{s.name}</h2>
              <TimeBar s={s} />
              {s.sections.map((x) => (
                <div className="sec" key={x.id}>
                  <h3 style={{ borderLeft: `5px solid ${secColor(categories, x.cat)}`, paddingLeft: 8 }}>
                    {x.name} <span className="ct">{+x.minutes || 0} min</span>
                  </h3>
                  {x.items.length ? (
                    <ul>
                      {x.items.map((it) => {
                        const e = exercises.find((o) => o.id === it.exId);
                        const dose = [it.sets && it.sets + " Sätze", it.amount && it.amount + (it.unit ? " " + it.unit : ""), it.rest && "Pause " + it.rest].filter(Boolean).join(" · ");
                        return (
                          <li key={it.id}>
                            <a className="pin" onClick={() => e && setSheet({ mode: "detail", id: e.id })}>{e ? e.name : "Gelöschte Übung"}</a>
                            {dose && <span className="ct"> · {dose}</span>}
                            {it.note && <span className="ct"> · {it.note}</span>}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="ct" style={{ margin: 0 }}>Keine Übungen</p>
                  )}
                </div>
              ))}
              {s.notes && <div className="sec"><h3>Notizen</h3><p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{s.notes}</p></div>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function ProgramEdit({ initial, isNew, restored, backRef, onClose, onEditSession }: {
  initial: Program;
  isNew: boolean;
  restored: boolean; // aus einem Entwurf geöffnet → noch nicht gespeichert
  backRef: RefObject<(() => void) | null>; // wird beim Zurückwischen im Browser aufgerufen
  onClose: () => void;
  onEditSession: (s: Session) => void;
}) {
  const { sessions, reload } = usePlan();
  const { toast, ask } = useUI();
  const [p, setP] = useState<Program>(initial);
  const [dirty, setDirty] = useState(isNew || restored);
  const [persisted, setPersisted] = useState(!isNew);
  const [busy, setBusy] = useState(false);
  const current = useDraft("program", p, initial, dirty); // sichert jede Änderung im Browser
  const [view, setView] = useState<string | null>(null); // Einheit im Seitenblatt
  const [pickDays, setPickDays] = useState<Record<string, number[]>>({});
  const [pickSess, setPickSess] = useState<Record<string, string>>({});

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const change = (fn: (x: Program) => Program) => {
    setP((x) => fn(structuredClone(x)));
    setDirty(true);
  };
  const setBlock = (bid: string, patch: Partial<Block>) => change((x) => ({ ...x, blocks: x.blocks.map((b) => (b.id === bid ? { ...b, ...patch } : b)) }));
  const sessById = (id: string) => sessions.find((s) => s.id === id);
  const sessOpts = sessions.filter((s) => s.kind === "session").sort((a, b) => a.name.localeCompare(b.name, "de"));

  async function save() {
    if (!p.name.trim()) {
      toast("Bitte einen Namen eingeben.");
      return false;
    }
    setBusy(true);
    try {
      await saveProgram(p);
      await reload();
      setPersisted(true);
      // Wurde während des Speicherns weitergetippt, bleibt der Entwurf bestehen
      if (current.current === p) {
        setDirty(false);
        clearDraft(p.id);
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

  async function leave() {
    if (!dirty) return true;
    const r = await ask<string | null>("Ungespeicherte Änderungen", <p>Möchtest du die Änderungen am Programm „{p.name}“ speichern?</p>, [
      { label: "Abbrechen", value: null },
      { label: "Verwerfen", value: "drop" },
      { label: "Speichern", value: "save", cls: "pri" },
    ]);
    if (!r) return false;
    if (r === "save") return save();
    clearDraft(p.id);
    return true;
  }
  async function back() {
    if (await leave()) onClose();
  }
  // Zurückwischen im Browser macht dasselbe wie der Knopf „← Alle Programme“
  useEffect(() => {
    backRef.current = back;
    return () => {
      backRef.current = null;
    };
  });

  function duplicate() {
    const c = structuredClone(p);
    c.id = uid();
    c.name += " (Kopie)";
    c.blocks = c.blocks.map((b) => ({ ...b, id: uid(), slots: b.slots.map((sl) => ({ ...sl, id: uid() })) }));
    c.days = {};
    c.pauses = [];
    setP(c);
    setDirty(true);
    setPersisted(false);
    window.scrollTo(0, 0);
    toast("Kopie erstellt – Status und Pausen zurückgesetzt, noch nicht gespeichert.");
  }

  async function remove() {
    const ok = await ask<boolean>("Programm löschen?", <p>„{p.name}“ wird endgültig gelöscht. Die Einheiten bleiben erhalten.</p>, [
      { label: "Abbrechen", value: false },
      { label: "Löschen", value: true, cls: "pri" },
    ]);
    if (!ok) return;
    try {
      await deleteProgram(p.id);
      clearDraft(p.id);
      await reload();
      toast("Gelöscht.");
      onClose();
    } catch {
      toast("Löschen fehlgeschlagen.");
    }
  }

  function addBlock() {
    change((x) => {
      const last = x.blocks[x.blocks.length - 1];
      const f = last ? (+last.to || 0) + 1 : 1;
      x.blocks.push({ id: uid(), name: "Block " + (x.blocks.length + 1), goal: "", from: String(f), to: String(Math.max(f, Math.min(+x.weeks || f, f + 3))), slots: [] });
      return x;
    });
  }

  async function removeBlock(b: Block) {
    if (b.slots.length) {
      const ok = await ask<boolean>("Block löschen?", <p>„{b.name}“ enthält {b.slots.length} eingeplante Einheiten.</p>, [
        { label: "Abbrechen", value: false },
        { label: "Löschen", value: true, cls: "pri" },
      ]);
      if (!ok) return;
    }
    change((x) => ({ ...x, blocks: x.blocks.filter((q) => q.id !== b.id) }));
  }

  function addSlots(b: Block) {
    const days = pickDays[b.id] || [];
    const sess = pickSess[b.id] || "";
    if (!sess) return toast("Bitte eine Einheit wählen.");
    if (!days.length) return toast("Bitte mindestens einen Wochentag wählen.");
    setBlock(b.id, { slots: [...b.slots, ...days.map((d) => ({ id: uid(), day: d, sessionId: sess }))] });
    setPickDays((x) => ({ ...x, [b.id]: [] }));
  }

  function pauseAt(cw: number) {
    change((x) => ({ ...x, pauses: [...x.pauses.map((q) => (q >= cw ? q + 1 : q)), cw].sort((a, b) => a - b) }));
    toast("Pause eingefügt – die folgenden Wochen sind um eine Woche verschoben.");
  }
  const unpause = (cw: number) => change((x) => ({ ...x, pauses: x.pauses.filter((q) => q !== cw).map((q) => (q > cw ? q - 1 : q)) }));

  const setWeekNote = (pw: number, field: "goal" | "notes", v: string) =>
    change((x) => {
      const o = x.weekNotes[pw] || { goal: "", notes: "" };
      o[field] = v;
      if (!o.goal && !o.notes) delete x.weekNotes[pw];
      else x.weekNotes[pw] = o;
      return x;
    });
  const setDay = (k: string, patch: Partial<{ status: DayStatus; note: string }>) =>
    change((x) => {
      const prev = x.days[k] ?? { status: "planned" as DayStatus, note: "" };
      const o = { ...prev, ...patch };
      if (o.status === "planned" && !o.note) delete x.days[k];
      else x.days[k] = o;
      return x;
    });

  const m = monday(p);
  const w = calWeeks(p);
  const done = Object.values(p.days).filter((d) => d.status === "done").length;
  const tot = w.reduce((a, x) => a + (x.pause ? 0 : slotsOf(p, x.pw!).length), 0);

  return (
    <section className="tv pv">
      <div className="ptop">
        <button className="btn ghost" onClick={back}>← Alle Programme</button>
        <div className="acts">
          {persisted && (
            <>
              <button className="btn sm" onClick={() => programPdf(p, sessions).catch(() => toast("PDF konnte nicht erstellt werden."))}>PDF</button>
              <button className="btn sm" onClick={duplicate}>Duplizieren</button>
              <button className="btn sm warn" onClick={remove}>Löschen</button>
            </>
          )}
          <button className="btn pri" onClick={save} disabled={busy}>{dirty ? "Speichern" : "Gespeichert ✓"}</button>
        </div>
      </div>

      <div className="form" style={{ margin: "18px 0 22px" }}>
        <label>
          <span>Name des Programms</span>
          <input value={p.name} onChange={(e) => change((x) => ({ ...x, name: e.target.value }))} style={{ fontSize: 20, fontWeight: 600 }} />
        </label>
        <div className="f3">
          <label><span>Team / Gruppe</span><input value={p.team} placeholder="z. B. U14" onChange={(e) => change((x) => ({ ...x, team: e.target.value }))} /></label>
          <label><span>Startdatum</span><input type="date" value={p.start} onChange={(e) => change((x) => ({ ...x, start: e.target.value }))} /></label>
          <label><span>Wochen</span><input inputMode="numeric" value={p.weeks} onChange={(e) => change((x) => ({ ...x, weeks: num(e.target.value) }))} /></label>
        </div>
        <div>
          <BlockBar p={p} />
          <div className="ct" style={{ marginTop: 6 }}>
            {progRange(p)} · {tot} Einheiten geplant · {done} durchgeführt
            {p.pauses.length > 0 && ` · ${p.pauses.length} Pause${p.pauses.length > 1 ? "n" : ""}`}
          </div>
        </div>
      </div>

      <h2 style={{ fontSize: 24, marginBottom: 10 }}>Blöcke</h2>
      <p className="ct" style={{ margin: "-4px 0 12px" }}>Ein Block legt fest, welche Einheit an welchem Wochentag kommt – für die Wochen von–bis. Änderst du später eine Einheit, gilt das überall im Plan.</p>
      {p.blocks.map((b) => {
        const days = pickDays[b.id] || [];
        return (
          <div className="psec" key={b.id} style={{ borderLeftColor: bColor(p, b) }}>
            <div className="shead">
              <input className="sname" value={b.name} aria-label="Name des Blocks" onChange={(e) => setBlock(b.id, { name: e.target.value })} />
              <div className="va"><button className="btn sm warn" onClick={() => removeBlock(b)} aria-label="Block löschen">✕</button></div>
            </div>
            <div className="f3" style={{ marginBottom: 10 }}>
              <label className="form"><span className="ct">Woche von</span><input inputMode="numeric" value={b.from} onChange={(e) => setBlock(b.id, { from: num(e.target.value) })} /></label>
              <label className="form"><span className="ct">bis</span><input inputMode="numeric" value={b.to} onChange={(e) => setBlock(b.id, { to: num(e.target.value) })} /></label>
              <label className="form bgoal"><span className="ct">Ziel des Blocks</span><input value={b.goal} placeholder="z. B. Landetechnik & Grundkraft" onChange={(e) => setBlock(b.id, { goal: e.target.value })} /></label>
            </div>
            {[...b.slots].sort((x, y) => x.day - y.day).map((sl) => {
              const se = sessById(sl.sessionId);
              return (
                <div className="pkrow" key={sl.id}>
                  <b style={{ width: 30 }}>{WD[sl.day]}</b>
                  <a className="pin" style={{ flex: 1 }} onClick={() => setView(sl.sessionId)}>{se ? se.name : "Gelöschte Einheit"}</a>
                  <span className="ct">{se ? totalMin(se) + " min" : ""}</span>
                  <button className="btn sm warn" aria-label="Entfernen" onClick={() => setBlock(b.id, { slots: b.slots.filter((q) => q.id !== sl.id) })}>✕</button>
                </div>
              );
            })}
            <div className="tg" style={{ marginTop: 10 }}>
              <div className="hd">Einheit einplanen</div>
              <div className="chips" style={{ marginBottom: 8 }}>
                {WD.map((label, d) => (
                  <button key={d} className={`chip ${days.includes(d) ? "on" : ""}`} onClick={() => setPickDays((x) => { const cur = x[b.id] || []; return { ...x, [b.id]: cur.includes(d) ? cur.filter((q) => q !== d) : [...cur, d] }; })}>{label}</button>
                ))}
              </div>
              <div className="nv">
                <select value={pickSess[b.id] || ""} onChange={(e) => setPickSess((x) => ({ ...x, [b.id]: e.target.value }))}>
                  <option value="">{sessOpts.length ? "Einheit wählen …" : "Erst eine Einheit anlegen"}</option>
                  {sessOpts.map((s) => <option key={s.id} value={s.id}>{s.name} ({totalMin(s)} min)</option>)}
                </select>
                <button className="btn sm pri" onClick={() => addSlots(b)}>Einplanen</button>
              </div>
            </div>
          </div>
        );
      })}
      <button className="btn" onClick={addBlock}>+ Block</button>

      <h2 style={{ fontSize: 24, margin: "30px 0 12px" }}>Wochenplan</h2>
      {w.length ? (
        w.map((x) => {
          const from = addDays(m, (x.cw - 1) * 7);
          const to = addDays(from, 6);
          if (x.pause)
            return (
              <div className="wk pause" key={"p" + x.cw}>
                <div className="wkh">
                  <div><b>Pause / verschoben</b><div className="ct">{dShort(from)} – {dShort(to)}</div></div>
                  <button className="btn sm" onClick={() => unpause(x.cw)}>Pause entfernen</button>
                </div>
              </div>
            );
          const pw = x.pw!;
          const bl = blocksOf(p, pw);
          const wn = p.weekNotes[pw] || { goal: "", notes: "" };
          const sl = slotsOf(p, pw);
          return (
            <div className="wk" key={"w" + x.cw} style={{ borderLeftColor: bl[0] ? bColor(p, bl[0]) : "var(--line)" }}>
              <div className="wkh">
                <div>
                  <b>Woche {pw}</b> <span className="ct">· {dShort(from)} – {dShort(to)}{bl.length ? " · " + bl.map((b) => b.name).join(", ") : " · kein Block"}</span>
                </div>
                <button className="btn sm ghost" onClick={() => pauseAt(x.cw)}>Ab hier 1 Woche verschieben</button>
              </div>
              <input value={wn.goal} placeholder={bl[0]?.goal ? `Wochenziel (Block: ${bl[0].goal})` : "Wochenziel"} onChange={(e) => setWeekNote(pw, "goal", e.target.value)} />
              {sl.length ? (
                sl.map((s) => {
                  const se = sessById(s.sessionId);
                  const k = dayKey(pw, s.id);
                  const dd = p.days[k] || { status: "planned", note: "" };
                  return (
                    <div className={`wday ${dd.status === "cancelled" ? "aus" : ""} ${dd.status === "done" ? "done" : ""}`} key={k}>
                      <div className="wd1">
                        <b>{WD[s.day]} {dShort(addDays(from, s.day))}</b>
                        <a className="pin" onClick={() => setView(s.sessionId)}>{se ? se.name : "Gelöschte Einheit"}</a>
                        <select value={dd.status} aria-label="Status" onChange={(e) => setDay(k, { status: e.target.value as DayStatus })}>
                          {STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </div>
                      <input value={dd.note} placeholder="Notiz, z. B. Plyo nicht geschafft" onChange={(e) => setDay(k, { note: e.target.value })} />
                    </div>
                  );
                })
              ) : (
                <p className="ct" style={{ margin: "8px 0 0" }}>Keine Einheiten in dieser Woche.</p>
              )}
              <input value={wn.notes} placeholder="Notizen zur Woche" style={{ marginTop: 8 }} onChange={(e) => setWeekNote(pw, "notes", e.target.value)} />
            </div>
          );
        })
      ) : (
        <p className="ct">Trage oben die Anzahl Wochen ein.</p>
      )}
      <label style={{ display: "block", marginTop: 22 }}>
        <span className="ct">Notizen zum Programm</span>
        <textarea value={p.notes} onChange={(e) => change((x) => ({ ...x, notes: e.target.value }))} />
      </label>

      {view && (
        <SessionView
          s={sessById(view)}
          onClose={() => setView(null)}
          onEdit={async (s) => {
            if (!(await leave())) return;
            setView(null);
            onEditSession(s);
          }}
        />
      )}
    </section>
  );
}
