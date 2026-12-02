"use client";
// Bibliothek: links Filter, rechts Kategorie-Kacheln bzw. Kartenraster
import { useState } from "react";
import { useData } from "@/lib/data";
import { activeFilterCount, emptyFilters, haystack, hueOf, subName, tagNames, groupVisible, useUI, type Filters } from "@/lib/ui";
import { insertRow, num } from "@/lib/api";
import type { Category, Exercise, TagGroup } from "@/lib/types";

// Passt die Übung zu den Filtern? UND zwischen Gruppen, ODER innerhalb einer Gruppe.
function matches(e: Exercise, f: Filters, categories: Category[], groups: TagGroup[]) {
  if (!f.arch && e.archived) return false;
  if (f.fav && !e.fav) return false;
  if (f.coll && !e.collections.includes(f.coll)) return false;
  if (f.cat && e.cat !== f.cat) return false;
  if (f.sub && e.sub !== f.sub) return false;
  for (const g in f.tags) {
    const sel = f.tags[g];
    if (!sel.length) continue;
    if (!(e.tags[g] || []).some((x) => sel.includes(x))) return false;
  }
  const x = e.fields;
  const within = (n: number, lo: string, hi: string) => !((lo !== "" && n < +lo) || (hi !== "" && n > +hi));
  const players = num(f.players), age = num(f.age); // Eingabe darf "U13" sein → 13
  if (players !== "" && !within(+players, x.playersMin, x.playersMax)) return false;
  if (age !== "" && !within(+age, x.ageFrom, x.ageTo)) return false;
  if (f.q) {
    const hay = haystack(categories, groups, e);
    if (!f.q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w))) return false;
  }
  return true;
}

export function Library() {
  const { ready, error, categories, groups, exercises, collections, mediaUrl, reload } = useData();
  const { filters: f, setFilters, setSheet, toast } = useUI();
  const [showFilters, setShowFilters] = useState(false);
  const [newColl, setNewColl] = useState("");

  const set = (patch: Partial<Filters>) => setFilters((old) => ({ ...old, ...patch }));
  const hue = (id: string) => hueOf(categories, id);
  const live = exercises.filter((e) => f.arch || !e.archived);
  const cnt = (fn: (e: Exercise) => boolean) => live.filter(fn).length;
  const list = exercises.filter((e) => matches(e, f, categories, groups)).sort((a, b) => a.name.localeCompare(b.name, "de"));
  const af = activeFilterCount(f);
  const activeCats = categories.filter((c) => !c.archived);
  const overview = !f.cat && !f.all && !f.q && af === 0 && !f.arch && activeCats.length > 0;
  const c = categories.find((x) => x.id === f.cat);

  function toggleTag(g: string, v: string) {
    setFilters((old) => {
      const cur = old.tags[g] || [];
      return { ...old, tags: { ...old.tags, [g]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] } };
    });
  }

  async function addCollection() {
    const name = newColl.trim();
    if (!name) return;
    try {
      await insertRow("collections", { name, position: collections.length + 1 });
      setNewColl("");
      await reload();
    } catch {
      toast("Speichern fehlgeschlagen.");
    }
  }

  function card(e: Exercise) {
    const cat = categories.find((x) => x.id === e.cat);
    const img = mediaUrl(e.media.start);
    const tags = tagNames(groups, e).slice(0, 4);
    return (
      <button key={e.id} className="card" onClick={() => setSheet({ mode: "detail", id: e.id })}>
        <div className="thumb">
          {img ? (
            // eslint-disable-next-line @next/next/no-img-element -- signierte Supabase-Adresse
            <img src={img} alt="" loading="lazy" />
          ) : (
            <div className="ph" style={{ background: hue(e.cat) }}>{(cat?.name || "Übung").split(/[ ,&]/)[0]}</div>
          )}
          {img && <span className="tab" style={{ background: hue(e.cat) }}>{cat?.name}</span>}
          {e.fav && <span className="star">★</span>}
        </div>
        <div className="bd">
          <div className="nm">
            {e.name || "Ohne Namen"}
            {e.archived && <> <span className="count">(archiviert)</span></>}
          </div>
          <div className="ct">
            {cat?.name || "Keine Kategorie"}
            {e.sub && " › " + subName(categories, e.cat, e.sub)}
          </div>
          {tags.length > 0 && (
            <div className="mini">{tags.map((t, i) => <span key={i}>{t}</span>)}</div>
          )}
        </div>
      </button>
    );
  }

  return (
    <div className={`wrap`}>
      <aside className="side" style={showFilters ? { display: "block" } : undefined}>
        <h3>Schnellfilter</h3>
        <label className="row"><input type="checkbox" checked={f.fav} onChange={(e) => set({ fav: e.target.checked })} /> Nur Favoriten</label>
        <label className="row"><input type="checkbox" checked={f.arch} onChange={(e) => set({ arch: e.target.checked })} /> Archivierte zeigen</label>
        <div className="f2" style={{ marginTop: 8 }}>
          <label>
            <span style={{ fontSize: 13, color: "var(--mute)" }}>Spieler</span>
            <input inputMode="numeric" placeholder="z. B. 14" value={f.players} onChange={(e) => set({ players: e.target.value })} />
          </label>
          <label>
            <span style={{ fontSize: 13, color: "var(--mute)" }}>Altersstufe</span>
            <input placeholder="z. B. U13" value={f.age} onChange={(e) => set({ age: e.target.value })} />
          </label>
        </div>

        {ready && (
          <>
            <h3>Kategorie</h3>
            <div className="chips">
              {categories.filter((x) => !x.archived || f.cat === x.id).map((x) => (
                <button key={x.id} className={`chip ${f.cat === x.id ? "on" : ""}`} onClick={() => set({ cat: f.cat === x.id ? "" : x.id, sub: "" })}>
                  <span className="dot" style={{ background: hue(x.id) }} />
                  {x.name} <i>{cnt((e) => e.cat === x.id)}</i>
                </button>
              ))}
            </div>
            {c && (
              <>
                <h3>Unterkategorie</h3>
                <div className="chips">
                  {c.values.filter((v) => !v.archived || f.sub === v.id).map((v) => (
                    <button key={v.id} className={`chip ${f.sub === v.id ? "on" : ""}`} onClick={() => set({ sub: f.sub === v.id ? "" : v.id })}>
                      {v.name} <i>{cnt((e) => e.cat === c.id && e.sub === v.id)}</i>
                    </button>
                  ))}
                </div>
              </>
            )}
            {groups.filter((g) => !g.archived && groupVisible(g, f.cat)).map((g) => {
              const sel = f.tags[g.id] || [];
              const vals = g.values.filter((v) => !v.archived || sel.includes(v.id));
              if (!vals.length) return null;
              return (
                <div key={g.id}>
                  <h3>{g.name}</h3>
                  <div className="chips">
                    {vals.map((v) => (
                      <button key={v.id} className={`chip ${sel.includes(v.id) ? "on" : ""}`} onClick={() => toggleTag(g.id, v.id)}>
                        {v.name} <i>{cnt((e) => (e.tags[g.id] || []).includes(v.id))}</i>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            <h3>Sammlungen</h3>
            <div className="chips">
              {collections.map((k) => (
                <button key={k.id} className={`chip ${f.coll === k.id ? "on" : ""}`} onClick={() => set({ coll: f.coll === k.id ? "" : k.id })}>
                  {k.name} <i>{cnt((e) => e.collections.includes(k.id))}</i>
                </button>
              ))}
            </div>
            <div className="nv">
              <input placeholder="Neue Sammlung" value={newColl} onChange={(e) => setNewColl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addCollection()} />
              <button className="btn sm" onClick={addCollection}>+</button>
            </div>
          </>
        )}
      </aside>

      <main className="main">
        {error && <div className="note">{error}</div>}
        {ready && !categories.length && <div className="note">Noch keine Kategorien und Tags angelegt. Lege sie unter „Tags verwalten“ an.</div>}
        <div className="bar">
          <input className="search" type="search" placeholder="Suchen: Name, Synonym, Tag …" value={f.q} onChange={(e) => set({ q: e.target.value.trimStart() })} />
          <button className="btn fbtn" onClick={() => setShowFilters((v) => !v)}>{af ? `Filter (${af})` : "Filter"}</button>
          <button className="btn ghost sm" onClick={() => setFilters(emptyFilters())}>Filter zurücksetzen</button>
          <span className="count">{ready ? (overview ? `${activeCats.length} Kategorien` : `${list.length} Treffer`) : ""}</span>
        </div>

        {ready && !overview && (
          <div className="crumb">
            <button className="btn sm" onClick={() => setFilters(emptyFilters())}>← Übersicht</button>
            <h2 style={{ color: c ? hue(c.id) : "inherit" }}>{c ? c.name : f.q || af ? "Suchergebnis" : "Alle Übungen"}</h2>
            {c && (
              <div className="chips">
                <button className={`chip ${f.sub ? "" : "on"}`} onClick={() => set({ sub: "" })}>Alle</button>
                {c.values.filter((v) => !v.archived || f.sub === v.id).map((v) => (
                  <button key={v.id} className={`chip ${f.sub === v.id ? "on" : ""}`} onClick={() => set({ sub: f.sub === v.id ? "" : v.id })}>{v.name}</button>
                ))}
              </div>
            )}
          </div>
        )}

        {ready && (
          <div className={`grid ${overview ? "tiles" : ""}`}>
            {overview ? (
              <>
                {activeCats.map((x) => {
                  const n = exercises.filter((e) => !e.archived && e.cat === x.id).length;
                  return (
                    <button key={x.id} className="tile" style={{ background: hue(x.id) }} onClick={() => { set({ cat: x.id, sub: "", all: false }); window.scrollTo(0, 0); }}>
                      <h2>{x.name}</h2>
                      <div>
                        <div className="n">{n}<small>{n === 1 ? "Übung" : "Übungen"}</small></div>
                        <p>{x.values.filter((v) => !v.archived).map((v) => v.name).join(" · ")}</p>
                      </div>
                    </button>
                  );
                })}
                <button className="tile all" onClick={() => set({ all: true })}>
                  <h2>Alle Übungen</h2>
                  <div>
                    <div className="n">{exercises.filter((e) => !e.archived).length}<small>gesamt</small></div>
                    <p>Alles auf einen Blick, mit Filtern links</p>
                  </div>
                </button>
              </>
            ) : list.length ? (
              list.map(card)
            ) : (
              <div className="empty" style={{ gridColumn: "1/-1" }}>
                {exercises.length ? "Keine Übung passt zu diesen Filtern." : "Noch keine Übungen. Lege mit „+ Übung“ die erste an."}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
