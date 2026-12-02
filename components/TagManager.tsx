"use client";
// Seite "Tags verwalten": Tag-Gruppen, Werte, Kategorien, Unterkategorien und Sammlungen
import { useRef, useState } from "react";
import { useData } from "@/lib/data";
import { groupVisible, nUebungen, useUI } from "@/lib/ui";
import { deleteRow, insertRow, mergeSubcategory, mergeTagValue, setPositions, toggleGroupCategory, updateRow } from "@/lib/api";
import { SortableList, type RowTools } from "./Sortable";
import type { Category, TagGroup } from "@/lib/types";

// Eingabefeld, das erst beim Verlassen (oder Enter) speichert – wie im Prototyp
function RenameInput({ value, onSave, label, style }: { value: string; onSave: (v: string) => void; label: string; style?: React.CSSProperties }) {
  return (
    <input
      key={value}
      defaultValue={value}
      aria-label={label}
      style={style}
      onBlur={(e) => {
        const n = e.target.value.trim();
        if (n && n !== value) onSave(n);
        else e.target.value = value;
      }}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
    />
  );
}

type Kind = "tag" | "cat";
// Eine Gruppe (Tag-Gruppe oder Kategorie) mit ihren Werten
type Group = { id: string; name: string; archived: boolean; values: { id: string; name: string; archived: boolean }[] };

export function TagManager() {
  const { ready, categories, groups, exercises, collections, reload } = useData();
  const { toast, ask } = useUI();
  const [add, setAdd] = useState<Record<string, string>>({});
  const [ngName, setNgName] = useState("");
  const [ngMulti, setNgMulti] = useState(true);
  const [ncName, setNcName] = useState("");

  async function run(fn: () => Promise<unknown>, fail = "Speichern fehlgeschlagen.") {
    try {
      await fn();
      await reload();
    } catch (err) {
      console.error(err);
      toast(fail);
      await reload();
    }
  }

  const usage = (kind: Kind, gid: string, vid: string) =>
    exercises.filter((e) => (kind === "cat" ? e.cat === gid && e.sub === vid : (e.tags[gid] || []).includes(vid))).length;
  const similar = (g: Group, name: string) => {
    const n = name.trim().toLowerCase();
    if (n.length < 2) return [];
    return g.values.filter((v) => v.name.toLowerCase().includes(n) || n.includes(v.name.toLowerCase())).map((v) => v.name);
  };
  const groupTable = (k: Kind) => (k === "cat" ? "categories" : "tag_groups");
  const valueTable = (k: Kind) => (k === "cat" ? "subcategories" : "tag_values");

  async function addValue(kind: Kind, g: Group) {
    const key = kind + g.id;
    const name = (add[key] || "").trim();
    if (!name) return;
    const dup = g.values.find((v) => v.name.toLowerCase() === name.toLowerCase());
    if (dup) return toast(`„${dup.name}“ gibt es schon.`);
    await run(() =>
      insertRow(valueTable(kind), kind === "cat" ? { category_id: g.id, name, position: g.values.length + 1 } : { group_id: g.id, name, position: g.values.length + 1 }),
    );
    setAdd((a) => ({ ...a, [key]: "" }));
  }

  async function merge(kind: Kind, g: Group, vid: string) {
    const src = g.values.find((v) => v.id === vid)!;
    let target = "";
    const ok = await ask<boolean>(
      `„${src.name}“ zusammenführen`,
      <>
        <p>Alle Übungen mit „{src.name}“ bekommen stattdessen den gewählten Wert. „{src.name}“ wird danach entfernt.</p>
        <select defaultValue="" onChange={(e) => (target = e.target.value)}>
          <option value="">Ziel wählen …</option>
          {g.values.filter((v) => v.id !== vid).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
      </>,
      [
        { label: "Abbrechen", value: false },
        { label: "Zusammenführen", read: () => true, cls: "pri" },
      ],
    );
    if (!ok || !target) return;
    try {
      const n = kind === "cat" ? await mergeSubcategory(vid, target) : await mergeTagValue(vid, target);
      toast(`${nUebungen(n)} umgehängt.`);
    } catch (err) {
      console.error(err);
      toast("Zusammenführen fehlgeschlagen.");
    }
    await reload();
  }

  async function addGroup(kind: Kind) {
    if (kind === "tag") {
      const name = ngName.trim();
      if (!name) return;
      await run(() => insertRow("tag_groups", { name, multi: ngMulti, position: groups.length + 1 }));
      setNgName("");
    } else {
      const name = ncName.trim();
      if (!name) return;
      await run(() => insertRow("categories", { name, position: categories.length + 1 }));
      setNcName("");
    }
  }

  // Umschalter sperren, bis der Klick gespeichert ist – sonst rechnet ein schneller
  // zweiter Klick noch mit dem alten Stand.
  const busy = useRef(new Set<string>());
  async function once(key: string, fn: () => Promise<unknown>) {
    if (busy.current.has(key)) return;
    busy.current.add(key);
    try {
      await run(fn);
    } finally {
      busy.current.delete(key);
    }
  }

  async function toggleVisibility(g: TagGroup, catId: string) {
    const all = categories.map((c) => c.id);
    const willBeEmpty = (g.cats ?? all).length === 1 && (g.cats ?? all)[0] === catId;
    await once("vis" + g.id, () => toggleGroupCategory(g, catId, all));
    if (willBeEmpty) toast("Keine Kategorie gewählt heißt: überall sichtbar.");
  }

  function groupCard(kind: Kind, g: Group, tools: RowTools) {
    const tg = kind === "tag" ? (g as TagGroup) : null;
    const used = kind === "cat" ? exercises.filter((e) => e.cat === g.id).length : 0;
    const key = kind + g.id;
    const sim = similar(g, add[key] || "");
    return (
      <>
        <div className="ghead">
          {tools.grip}
          <RenameInput value={g.name} label="Name" onSave={(n) => run(() => updateRow(groupTable(kind), g.id, { name: n }))} />
          {tg ? (
            <select value={tg.multi ? "1" : "0"} onChange={(e) => run(() => updateRow("tag_groups", g.id, { multi: e.target.value === "1" }))}>
              <option value="1">Mehrfachauswahl</option>
              <option value="0">Einfachauswahl</option>
            </select>
          ) : (
            <span className="count">{nUebungen(used)}</span>
          )}
          {tools.up}
          {tools.down}
          <button className="btn sm" onClick={() => run(() => updateRow(groupTable(kind), g.id, { archived: !g.archived }))}>{g.archived ? "Reaktivieren" : "Archivieren"}</button>
        </div>
        {tg && (
          <div className="chips" style={{ marginBottom: 10 }}>
            <span className="count" style={{ alignSelf: "center", marginRight: 4 }}>Anzeigen bei:</span>
            {categories.map((c) => (
              <button key={c.id} className={`chip ${groupVisible(tg, c.id) ? "on" : ""}`} onClick={() => toggleVisibility(tg, c.id)}>{c.name}</button>
            ))}
          </div>
        )}
        <SortableList items={g.values} className="vrow" rowClass={(v) => (v.archived ? "ar" : "")} onReorder={(ids) => run(() => setPositions(valueTable(kind), ids))}>
          {(v, t) => {
            const u = usage(kind, g.id, v.id);
            return (
              <>
                {t.grip}
                <RenameInput value={v.name} label="Wert" onSave={(n) => run(() => updateRow(valueTable(kind), v.id, { name: n }))} />
                <span className="u">{nUebungen(u)}</span>
                <div className="va">
                  {t.up}
                  {t.down}
                  <button className="btn sm" disabled={g.values.length < 2} onClick={() => merge(kind, g, v.id)}>Zusammenführen</button>
                  {u ? (
                    <button className="btn sm" onClick={() => run(() => updateRow(valueTable(kind), v.id, { archived: !v.archived }))}>{v.archived ? "Reaktivieren" : "Archivieren"}</button>
                  ) : (
                    <button className="btn sm warn" onClick={() => run(() => deleteRow(valueTable(kind), v.id), "Löschen fehlgeschlagen.")}>Löschen</button>
                  )}
                </div>
              </>
            );
          }}
        </SortableList>
        <div className="nv">
          <input placeholder={kind === "cat" ? "Neue Unterkategorie" : "Neuer Wert"} value={add[key] || ""} onChange={(e) => setAdd((a) => ({ ...a, [key]: e.target.value }))} onKeyDown={(e) => e.key === "Enter" && addValue(kind, g)} />
          <button className="btn sm" onClick={() => addValue(kind, g)}>Hinzufügen</button>
        </div>
        <div className="hint">{sim.length ? "Ähnlich vorhanden: " + sim.join(", ") : ""}</div>
      </>
    );
  }

  if (!ready) return <section className="tv"><h2>Tags verwalten</h2><p>Lädt …</p></section>;

  return (
    <section className="tv">
      <h2>Tags verwalten</h2>
      <p>Umbenennen wirkt sofort bei allen Übungen. Werte, die noch verwendet werden, kannst du archivieren oder mit einem anderen Wert zusammenführen; ungenutzte Werte lassen sich löschen. Reihenfolge per Griff ⋮⋮ ziehen oder mit den Pfeilen.</p>

      <h2 style={{ fontSize: 22, margin: "10px 0 12px" }}>Tag-Gruppen</h2>
      <SortableList items={groups} className="gcard" onReorder={(ids) => run(() => setPositions("tag_groups", ids))}>
        {(g, t) => groupCard("tag", g, t)}
      </SortableList>
      <div className="gcard">
        <h3>Neue Tag-Gruppe</h3>
        <div className="addg">
          <input placeholder="z. B. Sportart" value={ngName} onChange={(e) => setNgName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addGroup("tag")} />
          <select value={ngMulti ? "1" : "0"} onChange={(e) => setNgMulti(e.target.value === "1")}>
            <option value="1">Mehrfachauswahl</option>
            <option value="0">Einfachauswahl</option>
          </select>
          <button className="btn pri sm" onClick={() => addGroup("tag")}>Anlegen</button>
        </div>
      </div>

      <div className="gcard">
        <h3>Organisation</h3>
        <p className="count" style={{ margin: "4px 0 10px" }}>Spielerzahl, Sozialform, Feldgröße, Dauer, Intensität, Altersstufe, Material. Die Dosierung erscheint immer.</p>
        <div className="chips">
          <span className="count" style={{ alignSelf: "center", marginRight: 4 }}>Anzeigen bei:</span>
          {categories.map((c: Category) => (
            <button key={c.id} className={`chip ${c.show_org ? "on" : ""}`} onClick={() => once("org" + c.id, () => updateRow("categories", c.id, { show_org: !c.show_org }))}>{c.name}</button>
          ))}
        </div>
      </div>

      <h2 style={{ fontSize: 22, margin: "28px 0 12px" }}>Kategorien & Unterkategorien</h2>
      <SortableList items={categories} className="gcard" onReorder={(ids) => run(() => setPositions("categories", ids))}>
        {(g, t) => groupCard("cat", g, t)}
      </SortableList>
      <div className="gcard">
        <h3>Neue Hauptkategorie</h3>
        <div className="addg">
          <input placeholder="Name der Kategorie" value={ncName} onChange={(e) => setNcName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addGroup("cat")} />
          <button className="btn pri sm" onClick={() => addGroup("cat")}>Anlegen</button>
        </div>
      </div>

      <h2 style={{ fontSize: 22, margin: "28px 0 12px" }}>Sammlungen</h2>
      <div className="gcard">
        {collections.length ? (
          <SortableList items={collections} className="vrow" onReorder={(ids) => run(() => setPositions("collections", ids))}>
            {(k, t) => (
              <>
                {t.grip}
                <RenameInput value={k.name} label="Sammlung" onSave={(n) => run(() => updateRow("collections", k.id, { name: n }))} />
                <span className="u">{nUebungen(exercises.filter((e) => e.collections.includes(k.id)).length)}</span>
                <div className="va">
                  {t.up}
                  {t.down}
                  <button
                    className="btn sm warn"
                    onClick={async () => {
                      const yes = await ask<boolean>("Sammlung löschen?", <p>„{k.name}“ wird gelöscht. Die Übungen bleiben erhalten.</p>, [
                        { label: "Abbrechen", value: false },
                        { label: "Löschen", value: true, cls: "pri" },
                      ]);
                      if (yes) await run(() => deleteRow("collections", k.id), "Löschen fehlgeschlagen.");
                    }}
                  >
                    Löschen
                  </button>
                </div>
              </>
            )}
          </SortableList>
        ) : (
          <p className="count" style={{ margin: 0 }}>Noch keine Sammlungen. Lege sie in der Bibliothek links unter „Sammlungen“ an.</p>
        )}
      </div>
    </section>
  );
}
