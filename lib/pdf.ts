"use client";
// PDF-Export für Einheiten und Programme (Aufbau wie im Prototyp)
import type { jsPDF } from "jspdf";
import type { Category, Exercise } from "@/lib/types";
import { HUES } from "@/lib/ui";
import { STATUS, WD, addDays, bColor, blocksOf, calWeeks, dShort, dayKey, doseTxt, fmtDate, monday, progRange, slotsOf, totalMin, type Program, type Session } from "@/lib/plan";

// Die Standardschrift im PDF kennt nur westeuropäische Zeichen → alles andere entfernen
const clean = (s: unknown) => String(s ?? "").replace(/[^\x20-\x7E -ÿ–—‘’“”•…€]/g, "");
const hexRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const fileName = (name: string, fallback: string, look: Look) =>
  (clean(name) || fallback).replace(/[^\w\-äöüÄÖÜß ]/g, "").trim().replace(/\s+/g, "_") + (look === "dark" ? "_dunkel" : "") + ".pdf";

// ── Aussehen ────────────────────────────────
// Hell = zum Ausdrucken, Dunkel = zum Anschauen am Bildschirm (Farben wie im Dunkelmodus der App)
export type Look = "light" | "dark";
type RGB = [number, number, number];
type Theme = { bg: RGB | null; panel: RGB | null; ink: RGB; sub: RGB; faint: RGB; line: RGB };
const THEMES: Record<Look, Theme> = {
  light: { bg: null, panel: null, ink: [0, 0, 0], sub: [90, 90, 90], faint: [110, 110, 110], line: [225, 225, 225] },
  dark: { bg: hexRgb("#101316"), panel: hexRgb("#22282d"), ink: hexRgb("#eef0f1"), sub: hexRgb("#b4bcc3"), faint: hexRgb("#9aa3ab"), line: hexRgb("#2a3036") },
};
const W = 210, H = 297, M = 16; // A4 und Seitenrand in mm

// Neues Dokument. "paint" färbt eine Seite ein und muss auch nach jedem Seitenumbruch laufen
async function newDoc(look: Look) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const t = THEMES[look];
  const paint = () => {
    if (t.bg) {
      doc.setFillColor(...t.bg);
      doc.rect(0, 0, W, H, "F");
    }
    doc.setTextColor(...t.ink);
  };
  paint();
  return { doc, t, paint };
}

// Farbiger Balken unter dem Titel (nur dunkle Version), z. B. Abschnitte nach Minuten
function colorBar(doc: jsPDF, y: number, parts: { size: number; color: RGB }[]) {
  const sum = parts.reduce((a, x) => a + x.size, 0);
  if (!sum) return;
  let x = M;
  for (const part of parts) {
    const w = (part.size / sum) * (W - 2 * M);
    doc.setFillColor(...part.color);
    doc.rect(x, y, Math.max(w - 0.6, 0.2), 2.4, "F");
    x += w;
  }
}

export async function sessionPdf(d: Session, categories: Category[], exercises: Exercise[], look: Look = "light") {
  const { doc, t, paint } = await newDoc(look);
  let y = M;
  const need = (h: number) => {
    if (y + h > H - M) {
      doc.addPage();
      paint();
      y = M;
    }
  };
  const color = (cat: string) => {
    const i = categories.findIndex((c) => c.id === cat);
    return i >= 0 ? HUES[i % HUES.length] : "#8a939b";
  };

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  const title: string[] = doc.splitTextToSize(clean(d.name), W - 2 * M);
  doc.text(title, M, y + 6);
  y += 13 + (title.length - 1) * 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(...t.sub);
  doc.text(clean([d.kind === "structure" ? "Strukturvorlage" : fmtDate(d.date), d.team, totalMin(d) + " min"].filter(Boolean).join("  ·  ")), M, y);
  if (look === "dark") {
    y += 4;
    colorBar(doc, y, d.sections.map((x) => ({ size: +x.minutes || 0, color: hexRgb(color(x.cat)) })));
    y += 2;
  }
  y += 9;
  doc.setTextColor(...t.ink);

  for (const x of d.sections) {
    need(18);
    if (t.panel) {
      doc.setFillColor(...t.panel);
      doc.rect(M, y - 0.7, W - 2 * M, 8.4, "F");
    }
    doc.setFillColor(...hexRgb(color(x.cat)));
    doc.rect(M, t.panel ? y - 0.7 : y, 2.5, t.panel ? 8.4 : 7, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(clean(x.name), M + 6, y + 5.5);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text(`${+x.minutes || 0} min`, W - M - (t.panel ? 3 : 0), y + 5.5, { align: "right" });
    y += t.panel ? 13.5 : 12;
    if (!x.items.length) {
      doc.setFontSize(10);
      doc.setTextColor(...t.faint);
      doc.text("Keine Übungen", M + 6, y);
      doc.setTextColor(...t.ink);
      y += 8;
    }
    for (const it of x.items) {
      const e = exercises.find((o) => o.id === it.exId);
      doc.setFontSize(11);
      doc.setFont("helvetica", "bold");
      const nameL = doc.splitTextToSize(clean(e ? e.name : "Gelöschte Übung"), W - 2 * M - 66);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      const cues = (e?.cues || []).slice(0, 2).join("  /  ");
      const subL = cues ? doc.splitTextToSize(clean("Cues: " + cues), W - 2 * M - 6) : [];
      const noteL = it.note ? doc.splitTextToSize(clean("Notiz: " + it.note), W - 2 * M - 6) : [];
      need(nameL.length * 5 + (subL.length + noteL.length) * 4.4 + 6);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text(nameL, M + 6, y);
      doc.setFont("helvetica", "normal");
      doc.text(clean(doseTxt(it)), W - M, y, { align: "right" });
      y += nameL.length * 5;
      doc.setFontSize(9.5);
      doc.setTextColor(...t.sub);
      if (subL.length) {
        doc.text(subL, M + 6, y);
        y += subL.length * 4.4;
      }
      if (noteL.length) {
        doc.text(noteL, M + 6, y);
        y += noteL.length * 4.4;
      }
      doc.setTextColor(...t.ink);
      doc.setDrawColor(...t.line);
      doc.line(M + 6, y, W - M, y);
      y += 5;
    }
    y += 3;
  }
  if (d.notes) {
    need(14);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Notizen", M, y);
    y += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10.5);
    // Jede Zeile einzeln umbrechen, damit die eigenen Absätze erhalten bleiben
    const lines: string[] = d.notes.split("\n").flatMap((n) => doc.splitTextToSize(clean(n), W - 2 * M));
    for (const l of lines) {
      need(5);
      doc.text(l, M, y);
      y += 5;
    }
  }
  doc.save(fileName(d.name, "Einheit", look));
}

export async function programPdf(p: Program, sessions: Session[], look: Look = "light") {
  const { doc, t, paint } = await newDoc(look);
  let y = M;
  const m = monday(p);
  const need = (h: number) => {
    if (y + h > H - M) {
      doc.addPage();
      paint();
      y = M;
    }
  };
  const sessById = (id: string) => sessions.find((s) => s.id === id);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  const title: string[] = doc.splitTextToSize(clean(p.name), W - 2 * M);
  doc.text(title, M, y + 6);
  y += 13 + (title.length - 1) * 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(...t.sub);
  doc.text(clean([p.team, progRange(p), (+p.weeks || 0) + " Wochen"].filter(Boolean).join("  ·  ")), M, y);
  if (look === "dark") {
    y += 4;
    const gray = t.line;
    colorBar(doc, y, calWeeks(p).map((x) => {
      const b = x.pause ? undefined : blocksOf(p, x.pw!)[0];
      return { size: 1, color: b ? hexRgb(bColor(p, b)) : gray };
    }));
    y += 3;
  }
  y += 8;
  doc.setTextColor(...t.ink);
  for (const b of p.blocks) {
    need(6);
    doc.setFillColor(...hexRgb(bColor(p, b)));
    doc.rect(M, y - 3.2, 3, 3.2, "F");
    doc.setFontSize(10);
    doc.text(clean(`${b.name} (Woche ${b.from}–${b.to})${b.goal ? ": " + b.goal : ""}`), M + 5, y);
    y += 5;
  }
  y += 4;

  for (const x of calWeeks(p)) {
    const from = addDays(m, (x.cw - 1) * 7);
    if (x.pause) {
      need(9);
      doc.setFontSize(11);
      doc.setTextColor(...t.faint);
      doc.text(clean(`Pause / verschoben · ${dShort(from)} – ${dShort(addDays(from, 6))}`), M, y);
      doc.setTextColor(...t.ink);
      y += 9;
      continue;
    }
    const pw = x.pw!;
    const sl = slotsOf(p, pw);
    const wn = p.weekNotes[pw];
    const bl = blocksOf(p, pw);
    need(14 + sl.length * 6);
    if (t.panel) {
      doc.setFillColor(...t.panel);
      doc.rect(M, y - 5, W - 2 * M, 7.5, "F");
    }
    doc.setFillColor(...(bl[0] ? hexRgb(bColor(p, bl[0])) : ([200, 200, 200] as RGB)));
    doc.rect(M, t.panel ? y - 5 : y - 4, 2.5, t.panel ? 7.5 : 5.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(clean(`Woche ${pw}`), M + 5, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(...t.sub);
    doc.text(clean(`${dShort(from)} – ${dShort(addDays(from, 6))}${bl.length ? " · " + bl.map((b) => b.name).join(", ") : ""}`), M + 28, y);
    doc.setTextColor(...t.ink);
    y += t.panel ? 8 : 6;
    if (wn?.goal) {
      doc.setFontSize(10);
      doc.text(doc.splitTextToSize(clean("Ziel: " + wn.goal), W - 2 * M - 5), M + 5, y);
      y += 5;
    }
    for (const s of sl) {
      const se = sessById(s.sessionId);
      const dd = p.days[dayKey(pw, s.id)];
      doc.setFontSize(10.5);
      doc.text(clean(`${WD[s.day]} ${dShort(addDays(from, s.day))}`), M + 5, y);
      doc.text(clean(se ? `${se.name} (${totalMin(se)} min)` : "Gelöschte Einheit"), M + 28, y);
      const st = STATUS.find((z) => z[0] === dd?.status);
      if (st && st[0] !== "planned") {
        doc.setTextColor(...t.faint);
        doc.text(clean(st[1]), W - M, y, { align: "right" });
        doc.setTextColor(...t.ink);
      }
      y += 5.2;
      if (dd?.note) {
        doc.setFontSize(9);
        doc.setTextColor(...t.faint);
        doc.text(doc.splitTextToSize(clean(dd.note), W - 2 * M - 28), M + 28, y);
        doc.setTextColor(...t.ink);
        y += 4.6;
      }
    }
    if (wn?.notes) {
      doc.setFontSize(9);
      doc.setTextColor(...t.faint);
      doc.text(doc.splitTextToSize(clean("Notiz: " + wn.notes), W - 2 * M - 5), M + 5, y);
      doc.setTextColor(...t.ink);
      y += 4.6;
    }
    y += 4;
  }
  doc.save(fileName(p.name, "Programm", look));
}
