"use client";
// Formular zum Anlegen und Bearbeiten einer Übung (Seitenblatt rechts)
import { useState } from "react";
import { useData } from "@/lib/data";
import { groupVisible, lines, orgVisible, useUI } from "@/lib/ui";
import { insertRow, removeMedia, saveExercise, uploadMedia } from "@/lib/api";
import { DOSE, INTENSITY, LINKS, SOCIAL, type Exercise, type Fields, type MediaKind } from "@/lib/types";

const MAX_MB = 50; // Grenze des kostenlosen Supabase-Speichers pro Datei

// Auswahlfeld mit Platzhalter
function Select({ value, onChange, options, placeholder }: { value: string; onChange: (v: string) => void; options: (string | [string, string])[]; placeholder: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{placeholder}</option>
      {options.map((o) => {
        const [v, l] = Array.isArray(o) ? o : [o, o];
        return <option key={v} value={v}>{l}</option>;
      })}
    </select>
  );
}

// Mehrzeiliges Feld für Listen (ein Eintrag pro Zeile). Der Text bleibt beim Tippen erhalten.
function ListArea({ label, value, onChange, placeholder }: { label: string; value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [text, setText] = useState(value.join("\n"));
  return (
    <label>
      <span>{label}</span>
      <textarea value={text} placeholder={placeholder} onChange={(e) => { setText(e.target.value); onChange(lines(e.target.value)); }} />
    </label>
  );
}

export function ExerciseEdit({ initial, isNew }: { initial: Exercise; isNew: boolean }) {
  const { categories, groups, exercises, mediaUrl, reload } = useData();
  const { setSheet, toast } = useUI();
  const [d, setD] = useState<Exercise>(initial);
  const [busy, setBusy] = useState(false);
  const [newVal, setNewVal] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState<Partial<Record<MediaKind, string>>>({});
  // Vorschau neu hochgeladener Dateien (signierte Adresse gibt es erst nach dem Speichern)
  const [previews, setPreviews] = useState<Partial<Record<MediaKind, string>>>({});

  const set = (patch: Partial<Exercise>) => setD((x) => ({ ...x, ...patch }));
  const setF = (patch: Partial<Fields>) => setD((x) => ({ ...x, fields: { ...x.fields, ...patch } }));
  const c = categories.find((x) => x.id === d.cat);
  const showOrg = orgVisible(categories, d.cat);

  function toggleTag(gid: string, vid: string) {
    const g = groups.find((x) => x.id === gid)!;
    setD((x) => {
      const cur = x.tags[gid] || [];
      const next = cur.includes(vid) ? cur.filter((v) => v !== vid) : g.multi ? [...cur, vid] : [vid];
      return { ...x, tags: { ...x.tags, [gid]: next } };
    });
  }

  // Ähnliche bestehende Werte (gegen Dubletten)
  function similar(gid: string, name: string) {
    const n = name.trim().toLowerCase();
    if (n.length < 2) return [];
    return (groups.find((g) => g.id === gid)?.values || []).filter((v) => v.name.toLowerCase().includes(n) || n.includes(v.name.toLowerCase())).map((v) => v.name);
  }

  // "+ neuer Wert" schreibt direkt in die Tag-Verwaltung
  async function addValue(gid: string) {
    const name = (newVal[gid] || "").trim();
    if (!name) return;
    const g = groups.find((x) => x.id === gid)!;
    const dup = g.values.find((v) => v.name.toLowerCase() === name.toLowerCase());
    let id = dup?.id;
    if (dup) toast(`„${dup.name}“ gibt es schon.`);
    else {
      try {
        id = (await insertRow("tag_values", { group_id: gid, name, position: g.values.length + 1 })).id;
        await reload();
      } catch {
        toast("Speichern fehlgeschlagen.");
        return;
      }
    }
    if (id && !(d.tags[gid] || []).includes(id)) toggleTag(gid, id);
    setNewVal((x) => ({ ...x, [gid]: "" }));
  }

  async function upload(kind: MediaKind, file?: File) {
    if (!file) return;
    if (file.size > MAX_MB * 1024 * 1024) {
      toast(`Datei ist größer als ${MAX_MB} MB.`);
      return;
    }
    setUploading((u) => ({ ...u, [kind]: "Lädt hoch …" }));
    try {
      const path = await uploadMedia(d.id, kind, file);
      setD((x) => ({ ...x, media: { ...x.media, [kind]: path } }));
      setPreviews((p) => ({ ...p, [kind]: URL.createObjectURL(file) }));
      setUploading((u) => ({ ...u, [kind]: "" }));
    } catch (err) {
      console.error(err);
      setUploading((u) => ({ ...u, [kind]: "Upload fehlgeschlagen." }));
    }
  }

  async function save() {
    if (!d.name.trim()) return toast("Bitte einen Namen eingeben.");
    if (!d.cat) return toast("Bitte eine Kategorie wählen.");
    setBusy(true);
    try {
      await saveExercise({ ...d, name: d.name.trim() });
      // Ersetzte oder entfernte Dateien aufräumen (wenn keine andere Übung sie nutzt)
      const kept = new Set([...Object.values(d.media), ...exercises.filter((o) => o.id !== d.id).flatMap((o) => Object.values(o.media))]);
      const gone = Object.values(initial.media).filter((p): p is string => !!p && !kept.has(p));
      if (gone.length) await removeMedia(gone);
      await reload();
      setSheet({ mode: "detail", id: d.id });
      toast("Gespeichert.");
    } catch (err) {
      console.error(err);
      setBusy(false);
      toast("Speichern fehlgeschlagen.");
    }
  }

  const others = exercises.filter((o) => o.id !== d.id).sort((a, b) => a.name.localeCompare(b.name, "de"));
  const inp = (label: string, value: string, onChange: (v: string) => void, numeric = false) => (
    <label>
      <span>{label}</span>
      <input value={value} inputMode={numeric ? "numeric" : undefined} onChange={(e) => onChange(e.target.value)} />
    </label>
  );

  function mediaInput(kind: MediaKind, label: string, accept: string) {
    const path = d.media[kind];
    const src = previews[kind] || mediaUrl(path);
    return (
      <div className="tg">
        <div className="hd">{label}</div>
        <div className="up">
          {path && (
            <>
              {kind === "video" ? (
                <span className="count">Video hochgeladen</span>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={src} alt="" style={{ width: 110, aspectRatio: "16/10", objectFit: "cover", borderRadius: 6 }} />
              )}
              <button type="button" className="btn sm warn" onClick={() => setD((x) => { const m = { ...x.media }; delete m[kind]; return { ...x, media: m }; })}>
                Entfernen
              </button>
            </>
          )}
          <input type="file" accept={accept} onChange={(e) => upload(kind, e.target.files?.[0])} />
          <span className="count">{uploading[kind]}</span>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="sh-top">
        <button className="btn ghost" onClick={() => setSheet(isNew ? null : { mode: "detail", id: d.id })}>Abbrechen</button>
        <div className="acts"><button className="btn pri" onClick={save} disabled={busy}>Speichern</button></div>
      </div>
      <div className="sh-bd form">
        <h2>{isNew ? "Neue Übung" : "Übung bearbeiten"}</h2>

        <div className="sec" style={{ marginTop: 4 }}><h3>Basis</h3></div>
        {inp("Name *", d.name, (v) => set({ name: v }))}
        {inp("Synonyme (deutsch/englisch, für die Suche)", d.synonyms, (v) => set({ synonyms: v }))}
        {inp("Kurzbeschreibung (1 Satz)", d.short, (v) => set({ short: v }))}
        <div className="f2">
          <label>
            <span>Kategorie *</span>
            <Select value={d.cat} onChange={(v) => set({ cat: v, sub: "" })} placeholder="Kategorie wählen …" options={categories.filter((x) => !x.archived || x.id === d.cat).map((x) => [x.id, x.name])} />
          </label>
          <label>
            <span>Unterkategorie</span>
            <Select value={d.sub} onChange={(v) => set({ sub: v })} placeholder={c ? "Unterkategorie wählen …" : "Erst Kategorie wählen"} options={(c?.values || []).filter((v) => !v.archived || v.id === d.sub).map((v) => [v.id, v.name])} />
          </label>
        </div>

        <div className="sec"><h3>Medien</h3></div>
        <div className="f2">
          {mediaInput("start", "Bild Startposition", "image/*")}
          {mediaInput("end", "Bild Endposition", "image/*")}
        </div>
        {mediaInput("video", `Video (max. ${MAX_MB} MB)`, "video/*")}
        {inp("oder Video-Link (https://…)", d.videoLink, (v) => set({ videoLink: v.trim() }))}

        <div className="sec"><h3>Coaching</h3></div>
        <label>
          <span>Warum machen wir das? (für Laien-Trainer verständlich)</span>
          <textarea value={d.why} onChange={(e) => set({ why: e.target.value })} />
        </label>
        <ListArea label="Ausführung – ein Schritt pro Zeile" value={d.steps} onChange={(v) => set({ steps: v })} />
        <ListArea label="Coaching Cues – einer pro Zeile, möglichst externer Fokus" value={d.cues} onChange={(v) => set({ cues: v })} placeholder="z. B. Drück den Boden weg" />
        <ListArea label="Häufige Fehler & Korrektur – einer pro Zeile" value={d.errors} onChange={(v) => set({ errors: v })} />
        <label>
          <span>Sicherheitshinweise (optional)</span>
          <textarea value={d.safety} onChange={(e) => set({ safety: e.target.value })} />
        </label>

        <div className="sec"><h3>Tags</h3></div>
        {!d.cat ? (
          <p className="count">Wähle zuerst eine Kategorie, dann erscheinen die passenden Tags.</p>
        ) : (
          groups.filter((g) => !g.archived && groupVisible(g, d.cat)).map((g) => {
            const sel = d.tags[g.id] || [];
            const sim = similar(g.id, newVal[g.id] || "");
            return (
              <div className="tg" key={g.id}>
                <div className="hd">{g.name} <i>{g.multi ? "mehrfach" : "einfach"}</i></div>
                <div className="chips">
                  {g.values.filter((v) => !v.archived || sel.includes(v.id)).map((v) => (
                    <button type="button" key={v.id} className={`chip ${sel.includes(v.id) ? "on" : ""}`} onClick={() => toggleTag(g.id, v.id)}>{v.name}</button>
                  ))}
                </div>
                <div className="nv">
                  <input placeholder="+ neuer Wert" value={newVal[g.id] || ""} onChange={(e) => setNewVal((x) => ({ ...x, [g.id]: e.target.value }))} onKeyDown={(e) => e.key === "Enter" && addValue(g.id)} />
                  <button type="button" className="btn sm" onClick={() => addValue(g.id)}>Hinzufügen</button>
                </div>
                <div className="hint">{sim.length ? "Ähnlich vorhanden: " + sim.join(", ") : ""}</div>
              </div>
            );
          })
        )}

        <div className="sec"><h3>{showOrg ? "Organisation & Dosierung" : "Dosierung"}</h3></div>
        {showOrg && (
          <div className="form">
            <div className="f3">
              {inp("Spieler min", d.fields.playersMin, (v) => setF({ playersMin: v }), true)}
              {inp("Spieler max", d.fields.playersMax, (v) => setF({ playersMax: v }), true)}
              <label><span>Sozialform</span><Select value={d.fields.social} onChange={(v) => setF({ social: v })} options={SOCIAL} placeholder="–" /></label>
              {inp("Feld Länge (m)", d.fields.fieldL, (v) => setF({ fieldL: v }), true)}
              {inp("Feld Breite (m)", d.fields.fieldW, (v) => setF({ fieldW: v }), true)}
              {inp("Dauer (min)", d.fields.duration, (v) => setF({ duration: v }), true)}
              <label><span>Intensität</span><Select value={d.fields.intensity} onChange={(v) => setF({ intensity: v })} options={INTENSITY} placeholder="–" /></label>
              {inp("Alter von (U…)", d.fields.ageFrom, (v) => setF({ ageFrom: v }), true)}
              {inp("Alter bis (U…)", d.fields.ageTo, (v) => setF({ ageTo: v }), true)}
            </div>
            {inp("Material (z. B. 10 Hütchen, 6 Leibchen)", d.fields.material, (v) => setF({ material: v }))}
          </div>
        )}
        <div className="f2">
          <label><span>Dosierung Einheit</span><Select value={d.fields.doseUnit} onChange={(v) => setF({ doseUnit: v })} options={DOSE} placeholder="–" /></label>
          {inp("Sätze", d.fields.sets, (v) => setF({ sets: v }))}
          {inp("Menge pro Satz (z. B. 5)", d.fields.amount, (v) => setF({ amount: v }))}
          {inp("Pause (z. B. 60 s)", d.fields.rest, (v) => setF({ rest: v }))}
        </div>

        <div className="sec"><h3>Verknüpfungen</h3></div>
        {LINKS.map(([k, label]) => (
          <div className="tg" key={k}>
            <div className="hd">{label}</div>
            <div className="chips">
              {d[k].map((id) => exercises.find((x) => x.id === id)).filter((x): x is Exercise => !!x).map((o) => (
                <button type="button" key={o.id} className="chip on" onClick={() => set({ [k]: d[k].filter((x) => x !== o.id) })}>{o.name} ✕</button>
              ))}
            </div>
            <div className="nv">
              <Select
                value=""
                onChange={(v) => v && !d[k].includes(v) && set({ [k]: [...d[k], v] })}
                placeholder="+ Übung verknüpfen …"
                options={others.filter((o) => !d[k].includes(o.id)).map((o) => [o.id, o.name])}
              />
            </div>
          </div>
        ))}
        <label>
          <span>Eigene Notizen (intern)</span>
          <textarea value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
        </label>
        <div><button className="btn pri" onClick={save} disabled={busy}>Speichern</button></div>
      </div>
    </>
  );
}
