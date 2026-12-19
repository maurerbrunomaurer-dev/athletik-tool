"use client";
// Trainingsplanung: Einheiten, Strukturvorlagen und Programme laden, live halten und speichern.
// Aufbau wie lib/data.tsx: alles einmal laden, bei Änderungen (Realtime) neu laden.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

// ── Typen ───────────────────────────────────

export type Item = { id: string; exId: string; sets: string; amount: string; unit: string; rest: string; note: string };
export type Section = { id: string; name: string; minutes: string; cat: string; items: Item[] };
export type Session = {
  id: string;
  kind: "session" | "structure"; // structure = Strukturvorlage
  name: string;
  date: string; // YYYY-MM-DD oder ""
  team: string;
  duration: string;
  notes: string;
  sections: Section[];
};
export type Slot = { id: string; day: number; sessionId: string }; // day: 0 = Montag
export type Block = { id: string; name: string; goal: string; from: string; to: string; slots: Slot[] };
export type DayStatus = "planned" | "done" | "cancelled";
export type Program = {
  id: string;
  name: string;
  team: string;
  start: string;
  weeks: string;
  notes: string;
  blocks: Block[];
  pauses: number[]; // Kalenderwochen (ab 1), in denen pausiert wird
  weekNotes: Record<string, { goal: string; notes: string }>; // Programmwoche → Ziel/Notiz
  days: Record<string, { status: DayStatus; note: string }>; // `${woche}|${slotId}` → Status/Notiz
};

export const dayKey = (week: number, slotId: string) => `${week}|${slotId}`;
export const uid = () => crypto.randomUUID();

// ── Laden ───────────────────────────────────

type PlanData = {
  ready: boolean;
  error: string | null;
  sessions: Session[];
  programs: Program[];
  reload: () => Promise<void>;
};
const PlanContext = createContext<PlanData | null>(null);
export function usePlan() {
  const p = useContext(PlanContext);
  if (!p) throw new Error("usePlan muss innerhalb von <PlanProvider> benutzt werden");
  return p;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));

export function PlanProvider({ children }: { children: React.ReactNode }) {
  const sb = useMemo(() => createClient(), []);
  const [state, setState] = useState<Omit<PlanData, "reload">>({ ready: false, error: null, sessions: [], programs: [] });
  const seq = useRef(0);
  const latest = useRef<Promise<void>>(Promise.resolve());

  const loadOnce = useCallback(
    async (mySeq: number) => {
      try {
        const q = async (table: string, order?: string) => {
          let req = sb.from(table).select("*").limit(10000);
          if (order) req = req.order(order);
          const { data, error } = await req;
          if (error) throw error;
          return (data ?? []) as Row[];
        };
        const [ss, secs, items, progs, blocks, slots, weeks, pauses, occ] = await Promise.all([
          q("sessions"),
          q("session_sections", "position"),
          q("session_items", "position"),
          q("programs"),
          q("program_blocks", "position"),
          q("block_slots"),
          q("program_weeks"),
          q("program_pauses"),
          q("session_occurrences"),
        ]);
        if (mySeq !== seq.current) return;

        const sessions: Session[] = ss.map((x) => ({
          id: x.id,
          kind: x.kind === "structure" ? "structure" : "session",
          name: s(x.name),
          date: s(x.date),
          team: s(x.team_label),
          duration: s(x.duration_min),
          notes: s(x.notes),
          sections: secs
            .filter((sec) => sec.session_id === x.id)
            .map((sec) => ({
              id: sec.id,
              name: s(sec.name),
              minutes: s(sec.minutes),
              cat: s(sec.category_id),
              items: items
                .filter((it) => it.section_id === sec.id)
                .map((it) => ({ id: it.id, exId: it.exercise_id, sets: s(it.sets), amount: s(it.amount), unit: s(it.unit), rest: s(it.rest), note: s(it.note) })),
            })),
        }));

        const programs: Program[] = progs.map((p) => {
          const pb = blocks.filter((b) => b.program_id === p.id);
          const slotIds = new Set<string>();
          const blk: Block[] = pb.map((b) => ({
            id: b.id,
            name: s(b.name),
            goal: s(b.goal),
            from: s(b.week_from),
            to: s(b.week_to),
            slots: slots
              .filter((sl) => sl.block_id === b.id)
              .map((sl) => {
                slotIds.add(sl.id);
                return { id: sl.id, day: sl.weekday, sessionId: sl.session_id };
              }),
          }));
          const days: Program["days"] = {};
          occ
            .filter((o) => o.program_id === p.id && o.slot_id && slotIds.has(o.slot_id))
            .forEach((o) => (days[dayKey(o.week_no, o.slot_id)] = { status: o.status === "done" || o.status === "cancelled" ? o.status : "planned", note: s(o.note) }));
          const weekNotes: Program["weekNotes"] = {};
          weeks.filter((w) => w.program_id === p.id).forEach((w) => (weekNotes[String(w.week_no)] = { goal: s(w.goals), notes: s(w.notes) }));
          return {
            id: p.id,
            name: s(p.name),
            team: s(p.team_label),
            start: s(p.start_date),
            weeks: s(p.weeks),
            notes: s(p.notes),
            blocks: blk,
            pauses: pauses.filter((x) => x.program_id === p.id).map((x) => x.calendar_week).sort((a, b) => a - b),
            weekNotes,
            days,
          };
        });

        setState({ ready: true, error: null, sessions, programs });
      } catch (err) {
        console.error(err);
        if (mySeq !== seq.current) return;
        setState((st) => ({ ...st, ready: true, error: "Die Planung ist gerade nicht erreichbar. Prüfe die Verbindung." }));
      }
    },
    [sb],
  );

  // Nur der neueste Ladevorgang zählt (wie in lib/data.tsx)
  const load = useCallback(async () => {
    let p = loadOnce(++seq.current);
    latest.current = p;
    await p;
    while (latest.current !== p) {
      p = latest.current;
      await p;
    }
  }, [loadOnce]);

  useEffect(() => {
    load();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tables = ["sessions", "session_sections", "session_items", "programs", "program_blocks", "block_slots", "program_weeks", "program_pauses", "session_occurrences"];
    let channel = sb.channel("planung");
    for (const table of tables) {
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table }, () => {
        clearTimeout(timer);
        timer = setTimeout(load, 400);
      });
    }
    channel.subscribe();
    return () => {
      clearTimeout(timer);
      sb.removeChannel(channel);
    };
  }, [sb, load]);

  const value = useMemo(() => ({ ...state, reload: load }), [state, load]);
  return <PlanContext.Provider value={value}>{children}</PlanContext.Provider>;
}

// ── Speichern ───────────────────────────────

const sb = () => createClient();
async function check<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data;
}

export async function saveSession(x: Session) {
  await check(sb().rpc("save_session", { p: x }));
}
export async function deleteSession(id: string) {
  await check(sb().from("sessions").delete().eq("id", id));
}
export async function saveProgram(p: Program) {
  const days = Object.entries(p.days).map(([k, v]) => {
    const [week, slotId] = k.split("|");
    return { week: Number(week), slotId, status: v.status, note: v.note };
  });
  await check(sb().rpc("save_program", { p: { ...p, days } }));
}
export async function deleteProgram(id: string) {
  await check(sb().from("programs").delete().eq("id", id));
}

// ── Helfer für Anzeige und Berechnung ───────

export const WD = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
export const STATUS: [DayStatus, string][] = [
  ["planned", "geplant"],
  ["done", "durchgeführt"],
  ["cancelled", "ausgefallen"],
];
export const BHUES = ["#2f6f9f", "#c27c0e", "#1f8a70", "#7a4fb3", "#b5527a", "#5f7f22", "#3c5568", "#c13d27"];

const pad = (n: number) => String(n).padStart(2, "0");
export const today = () => {
  const t = new Date();
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
};
export const totalMin = (x: Session) => x.sections.reduce((a, sec) => a + (+sec.minutes || 0), 0);
export const fmtDate = (d: string) => {
  if (!d) return "Ohne Datum";
  const t = new Date(d + "T12:00");
  return isNaN(+t) ? d : t.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
};
export const dShort = (t: Date) => t.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
export const addDays = (t: Date, n: number) => {
  const x = new Date(t);
  x.setDate(x.getDate() + n);
  return x;
};
// Menge mit Einheit so, wie man es sagen würde:
// "10 pro Seite" bleibt so (klar, dass es Wiederholungen sind), eine reine Zahl bekommt ihre Einheit: "10 Wiederholungen".
export function amountTxt(amount = "", unit = "") {
  const a = amount.trim();
  if (!a || !unit) return a;
  // Zahl oder Bereich am Anfang ("ca. 10–15") und der Rest dahinter (" pro Bein")
  const m = a.match(/^((?:ca\.?\s*)?\d+(?:\s*[–-]\s*\d+)?)(.*)$/);
  const [num, rest] = m ? [m[1], m[2].trim()] : ["", a];
  // Bei Kontakten gehört das Wort immer dazu: "10–15 Kontakte pro Bein"
  if (unit === "Kontakte" && num && !/kontakt/i.test(a)) return `${num} Kontakte${rest ? " " + rest : ""}`;
  if (rest) return a;
  if (unit === "Wiederholungen") return num === "1" ? "1 Wiederholung" : `${num} Wiederholungen`;
  if (unit === "Distanz") return `${num} m`;
  return `${num} (${unit})`; // z. B. Zeit: ob Sekunden oder Minuten gemeint sind, ist nicht klar
}
export const doseTxt = (it: { sets?: string; amount?: string; unit?: string; rest?: string }) =>
  [it.sets ? it.sets + (it.sets.trim() === "1" ? " Satz" : " Sätze") : "", amountTxt(it.amount, it.unit), it.rest ? "Pause " + it.rest : ""].filter(Boolean).join(" · ");

// Kalenderwochen eines Programms: Pausen schieben die Programmwochen nach hinten
export type CalWeek = { cw: number; pw?: number; pause?: boolean };
export function calWeeks(p: Program): CalWeek[] {
  const out: CalWeek[] = [];
  const pauses = new Set(p.pauses);
  let cw = 1;
  const n = Math.min(+p.weeks || 0, 104);
  for (let pw = 1; pw <= n; pw++) {
    let guard = 0;
    while (pauses.has(cw) && guard++ < 200) {
      out.push({ cw, pause: true });
      cw++;
    }
    out.push({ cw, pw });
    cw++;
  }
  return out;
}
// Montag der Startwoche
export function monday(p: Program) {
  const st = new Date((p.start || today()) + "T12:00");
  const base = isNaN(+st) ? new Date() : st;
  return addDays(base, -((base.getDay() + 6) % 7));
}
export const blocksOf = (p: Program, pw: number) => p.blocks.filter((b) => pw >= (+b.from || 1) && pw <= (+b.to || 0));
export function slotsOf(p: Program, pw: number) {
  return blocksOf(p, pw)
    .flatMap((b) => b.slots.map((sl) => ({ ...sl, block: b })))
    .sort((a, b) => a.day - b.day);
}
export const bColor = (p: Program, b: Block) => BHUES[Math.max(0, p.blocks.indexOf(b)) % BHUES.length];
export function progRange(p: Program) {
  const w = calWeeks(p);
  if (!w.length || !p.start) return "";
  const m = monday(p);
  const end = addDays(m, w.length * 7 - 1);
  return `${dShort(m)} – ${dShort(end)} ${end.getFullYear()}`;
}
