"use client";
// Detailansicht einer Übung (Seitenblatt rechts)
import { useData } from "@/lib/data";
import { groupVisible, hueOf, orgVisible, safeLink, subName, useUI } from "@/lib/ui";
import { copyMedia, deleteExercise, saveExercise, setExerciseArchived, setFavorite, setInCollection } from "@/lib/api";
import { LINKS, type Exercise } from "@/lib/types";

// Abschnitt mit Überschrift
function Sec({ t, children }: { t: string; children: React.ReactNode }) {
  return <div className="sec"><h3>{t}</h3>{children}</div>;
}

export function ExerciseDetail({ e }: { e: Exercise }) {
  const data = useData();
  const { categories, groups, exercises, collections, mediaUrl, reload } = data;
  const { setSheet, toast, ask } = useUI();
  const c = categories.find((x) => x.id === e.cat);
  const f = e.fields;
  const hue = hueOf(categories, e.cat);
  const byId = (id: string) => exercises.find((x) => x.id === id);

  // Aktion ausführen, danach neu laden; bei Fehler Hinweis
  async function run(fn: () => Promise<unknown>, fail = "Speichern fehlgeschlagen.") {
    try {
      await fn();
      await reload();
      return true;
    } catch (err) {
      console.error(err);
      toast(fail);
      return false;
    }
  }

  async function duplicate() {
    const id = crypto.randomUUID();
    const ok = await run(async () => {
      const media = await copyMedia(e.media, id);
      await saveExercise({ ...e, id, name: e.name + " (Kopie)", media });
    }, "Duplizieren fehlgeschlagen.");
    if (ok) {
      setSheet({ mode: "detail", id });
      toast("Kopie angelegt.");
    }
  }

  async function remove() {
    // In Plänen verwendet → nur Archivieren möglich, alte Pläne bleiben vollständig
    if (e.usedInPlans > 0) {
      const r = await ask<string | null>(
        "Übung wird noch verwendet",
        <p>„{e.name}“ steckt in {e.usedInPlans === 1 ? "einem Eintrag" : `${e.usedInPlans} Einträgen`} deiner Trainingspläne. Löschen würde diese Pläne unvollständig machen. Archiviere sie stattdessen: Sie verschwindet aus der Bibliothek, die Pläne bleiben vollständig.</p>,
        [
          { label: "Abbrechen", value: null },
          ...(e.archived ? [] : [{ label: "Archivieren", value: "arch", cls: "pri" }]),
        ],
      );
      if (r === "arch") await run(() => setExerciseArchived(e.id, true));
      return;
    }
    const refs = exercises.filter((o) => o.id !== e.id && (o.regressions.includes(e.id) || o.progressions.includes(e.id) || o.variants.includes(e.id)));
    const r = await ask<string | null>(
      "Übung löschen?",
      <p>
        „{e.name}“ wird endgültig gelöscht, samt Bildern und Video.
        {refs.length > 0 && (
          <> Sie ist mit <b>{refs.length}</b> anderen Übungen verknüpft ({refs.map((o) => o.name).join(", ")}). Archivieren ist meist besser: Die Übung verschwindet aus der Liste, Verknüpfungen bleiben erhalten.</>
        )}
      </p>,
      [
        { label: "Abbrechen", value: null },
        ...(e.archived ? [] : [{ label: "Archivieren", value: "arch" }]),
        { label: "Endgültig löschen", value: "del", cls: "pri" },
      ],
    );
    if (r === "arch") await run(() => setExerciseArchived(e.id, true));
    if (r === "del") {
      const ok = await run(() => deleteExercise(e, exercises), "Löschen fehlgeschlagen.");
      if (ok) {
        setSheet(null);
        toast("Gelöscht.");
      }
    }
  }

  // Organisation & Dosierung als Kacheln
  const kv: [string, string][] = [];
  if (orgVisible(categories, e.cat)) {
    if (f.playersMin || f.playersMax) kv.push(["Spieler", `${f.playersMin || "–"} bis ${f.playersMax || "–"}`]);
    if (f.social) kv.push(["Sozialform", f.social]);
    if (f.fieldL || f.fieldW) kv.push(["Feldgröße", `${f.fieldL || "?"} × ${f.fieldW || "?"} m`]);
    if (f.duration) kv.push(["Dauer", f.duration + " min"]);
    if (f.intensity) kv.push(["Intensität", f.intensity]);
    if (f.ageFrom || f.ageTo) kv.push(["Altersstufe", `U${f.ageFrom || "?"} – U${f.ageTo || "?"}`]);
    if (f.material) kv.push(["Material", f.material]);
  }
  const dose = [f.sets ? f.sets + " Sätze" : "", f.amount ? f.amount + " " + (f.doseUnit || "") : "", f.rest ? "Pause " + f.rest : ""].filter(Boolean).join(" · ");
  if (dose) kv.push(["Standard-Dosierung", dose]);

  const tagRows = groups
    .filter((g) => groupVisible(g, e.cat))
    .map((g) => ({ g, vs: g.values.filter((v) => (e.tags[g.id] || []).includes(v.id)).map((v) => v.name) }))
    .filter((x) => x.vs.length);

  const start = mediaUrl(e.media.start), end = mediaUrl(e.media.end), video = mediaUrl(e.media.video), link = safeLink(e.videoLink);

  return (
    <>
      <div className="sh-top">
        <button className="btn ghost" onClick={() => setSheet(null)}>← Zurück</button>
        <div className="acts">
          <button className="btn sm" onClick={() => run(() => setFavorite(e.id, !e.fav))}>{e.fav ? "★ Favorit" : "☆ Favorit"}</button>
          <button className="btn sm" onClick={duplicate}>Duplizieren</button>
          <button className="btn sm" onClick={() => run(() => setExerciseArchived(e.id, !e.archived))}>{e.archived ? "Wiederherstellen" : "Archivieren"}</button>
          <button className="btn sm warn" onClick={remove}>Löschen</button>
          <button className="btn sm pri" onClick={() => setSheet({ mode: "edit", draft: structuredClone(e), isNew: false })}>Bearbeiten</button>
        </div>
      </div>
      <div className="sh-bd">
        <div className="ct" style={{ color: hue, fontWeight: 600 }}>
          {c?.name || "Keine Kategorie"}
          {e.sub && " › " + subName(categories, e.cat, e.sub)}
          {e.archived && " · archiviert"}
        </div>
        <h2 style={{ fontSize: 34, margin: "4px 0 8px" }}>{e.name}</h2>
        {e.short && <p style={{ margin: "0 0 6px" }}>{e.short}</p>}
        {e.synonyms && <p className="count" style={{ margin: 0 }}>Auch: {e.synonyms}</p>}

        {(start || end || video || link) && (
          <div className="sec">
            <div className="media">
              {/* eslint-disable @next/next/no-img-element -- signierte Supabase-Adressen */}
              {start && <figure><img src={start} alt="Startposition" /><figcaption>Startposition</figcaption></figure>}
              {end && <figure><img src={end} alt="Endposition" /><figcaption>Endposition</figcaption></figure>}
              {/* eslint-enable @next/next/no-img-element */}
              {video && <figure className="vid"><video src={video} controls playsInline preload="metadata" /></figure>}
              {link && <p className="vid"><a href={link} target="_blank" rel="noopener noreferrer">Video öffnen ↗</a></p>}
            </div>
          </div>
        )}

        {e.why && <Sec t="Warum machen wir das?"><p style={{ margin: 0 }}>{e.why}</p></Sec>}
        {e.steps.length > 0 && <Sec t="Ausführung"><ol>{e.steps.map((x, i) => <li key={i}>{x}</li>)}</ol></Sec>}
        {e.cues.length > 0 && <Sec t="Coaching Cues"><ul>{e.cues.map((x, i) => <li key={i}>{x}</li>)}</ul></Sec>}
        {e.errors.length > 0 && <Sec t="Häufige Fehler & Korrektur"><ul>{e.errors.map((x, i) => <li key={i}>{x}</li>)}</ul></Sec>}
        {e.safety && <Sec t="Sicherheitshinweise"><p style={{ margin: 0 }}>{e.safety}</p></Sec>}

        {kv.length > 0 && (
          <Sec t="Organisation">
            <div className="kv">{kv.map(([k, v]) => <div key={k}><b>{k}</b>{v}</div>)}</div>
          </Sec>
        )}
        {tagRows.length > 0 && (
          <Sec t="Tags">
            <div className="kv">{tagRows.map(({ g, vs }) => <div key={g.id}><b>{g.name}</b>{vs.join(", ")}</div>)}</div>
          </Sec>
        )}

        {LINKS.map(([k, label]) => {
          const list = e[k].map(byId).filter((x): x is Exercise => !!x);
          return list.length ? (
            <Sec key={k} t={label}>
              <div className="links">
                {list.map((o) => (
                  <a key={o.id} href="#" onClick={(ev) => { ev.preventDefault(); setSheet({ mode: "detail", id: o.id }); }}>{o.name}{o.archived ? " (archiviert)" : ""}</a>
                ))}
              </div>
            </Sec>
          ) : null;
        })}

        <Sec t="Sammlungen">
          <div className="chips">
            {collections.length ? (
              collections.map((k) => {
                const on = e.collections.includes(k.id);
                return (
                  <button key={k.id} className={`chip ${on ? "on" : ""}`} onClick={() => run(() => setInCollection(e.id, k.id, !on))}>{k.name}</button>
                );
              })
            ) : (
              <span className="count">Noch keine Sammlungen – lege links in den Filtern eine an.</span>
            )}
          </div>
        </Sec>
        {e.notes && <Sec t="Eigene Notizen"><p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{e.notes}</p></Sec>}
      </div>
    </>
  );
}
