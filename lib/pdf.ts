"use client";
// PDF-Export für Einheiten und Programme (Aufbau wie im Prototyp)
import type { Category, Exercise } from "@/lib/types";
import { HUES } from "@/lib/ui";
import { STATUS, WD, addDays, bColor, blocksOf, calWeeks, dShort, dayKey, doseTxt, fmtDate, monday, progRange, slotsOf, totalMin, type Program, type Session } from "@/lib/plan";

// Die Standardschrift im PDF kennt nur westeuropäische Zeichen → alles andere entfernen
const clean = (s: unknown) => String(s ?? "").replace(/[^\x20-\x7E -ÿ–—‘’“”•…€]/g, "");
const hexRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
const fileName = (name: string, fallback: string) => (clean(name) || fallback).replace(/[^\w\-äöüÄÖÜß ]/g, "").trim().replace(/\s+/g, "_") + ".pdf";

async function newDoc() {
  const { jsPDF } = await import("jspdf");
  return new jsPDF({ unit: "mm", format: "a4" });
}

export async function sessionPdf(d: Session, categories: Category[], exercises: Exercise[]) {
  const doc = await newDoc();
  const W = 210, H = 297, M = 16;
  let y = M;
  const need = (h: number) => {
    if (y + h > H - M) {
      doc.addPage();
      y = M;
    }
  };
  const color = (cat: string) => {
    const i = categories.findIndex((c) => c.id === cat);
    return i >= 0 ? HUES[i % HUES.length] : "#8a939b";
  };

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text(doc.splitTextToSize(clean(d.name), W - 2 * M), M, y + 6);
  y += 13;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(90);
  doc.text(clean([d.kind === "structure" ? "Strukturvorlage" : fmtDate(d.date), d.team, totalMin(d) + " min"].filter(Boolean).join("  ·  ")), M, y);
  y += 9;
  doc.setTextColor(0);

  for (const x of d.sections) {
    need(18);
    doc.setFillColor(...hexRgb(color(x.cat)));
    doc.rect(M, y, 2.5, 7, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(clean(x.name), M + 6, y + 5.5);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text(`${+x.minutes || 0} min`, W - M, y + 5.5, { align: "right" });
    y += 12;
    if (!x.items.length) {
      doc.setFontSize(10);
      doc.setTextColor(130);
      doc.text("Keine Übungen", M + 6, y);
      doc.setTextColor(0);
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
      doc.setTextColor(95);
      if (subL.length) {
        doc.text(subL, M + 6, y);
        y += subL.length * 4.4;
      }
      if (noteL.length) {
        doc.text(noteL, M + 6, y);
        y += noteL.length * 4.4;
      }
      doc.setTextColor(0);
      doc.setDrawColor(225);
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
    for (const l of doc.splitTextToSize(clean(d.notes), W - 2 * M)) {
      need(5);
      doc.text(l, M, y);
      y += 5;
    }
  }
  doc.save(fileName(d.name, "Einheit"));
}

export async function programPdf(p: Program, sessions: Session[]) {
  const doc = await newDoc();
  const W = 210, H = 297, M = 16;
  let y = M;
  const m = monday(p);
  const need = (h: number) => {
    if (y + h > H - M) {
      doc.addPage();
      y = M;
    }
  };
  const sessById = (id: string) => sessions.find((s) => s.id === id);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text(clean(p.name), M, y + 6);
  y += 13;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(90);
  doc.text(clean([p.team, progRange(p), (+p.weeks || 0) + " Wochen"].filter(Boolean).join("  ·  ")), M, y);
  y += 8;
  doc.setTextColor(0);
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
      doc.setTextColor(130);
      doc.text(clean(`Pause / verschoben · ${dShort(from)} – ${dShort(addDays(from, 6))}`), M, y);
      doc.setTextColor(0);
      y += 9;
      continue;
    }
    const pw = x.pw!;
    const sl = slotsOf(p, pw);
    const wn = p.weekNotes[pw];
    const bl = blocksOf(p, pw);
    need(14 + sl.length * 6);
    doc.setFillColor(...(bl[0] ? hexRgb(bColor(p, bl[0])) : ([200, 200, 200] as [number, number, number])));
    doc.rect(M, y - 4, 2.5, 5.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(clean(`Woche ${pw}`), M + 5, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(90);
    doc.text(clean(`${dShort(from)} – ${dShort(addDays(from, 6))}${bl.length ? " · " + bl.map((b) => b.name).join(", ") : ""}`), M + 28, y);
    doc.setTextColor(0);
    y += 6;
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
        doc.setTextColor(110);
        doc.text(clean(st[1]), W - M, y, { align: "right" });
        doc.setTextColor(0);
      }
      y += 5.2;
      if (dd?.note) {
        doc.setFontSize(9);
        doc.setTextColor(110);
        doc.text(doc.splitTextToSize(clean(dd.note), W - 2 * M - 28), M + 28, y);
        doc.setTextColor(0);
        y += 4.6;
      }
    }
    if (wn?.notes) {
      doc.setFontSize(9);
      doc.setTextColor(110);
      doc.text(doc.splitTextToSize(clean("Notiz: " + wn.notes), W - 2 * M - 5), M + 5, y);
      doc.setTextColor(0);
      y += 4.6;
    }
    y += 4;
  }
  doc.save(fileName(p.name, "Programm"));
}
