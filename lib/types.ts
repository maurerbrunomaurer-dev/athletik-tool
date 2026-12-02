// Datentypen, so wie die Oberfläche sie benutzt.
// (Die Datenbank-Spalten heißen teils anders – die Umwandlung passiert in lib/data.tsx und lib/api.ts.)

export type Subcategory = {
  id: string;
  category_id: string;
  name: string;
  position: number;
  archived: boolean;
};

export type Category = {
  id: string;
  name: string;
  position: number;
  archived: boolean;
  show_org: boolean; // Organisationsfelder (Spielerzahl, Feld …) anzeigen?
  values: Subcategory[]; // Unterkategorien
};

export type TagValue = {
  id: string;
  group_id: string;
  name: string;
  position: number;
  archived: boolean;
};

export type TagGroup = {
  id: string;
  name: string;
  multi: boolean;
  position: number;
  archived: boolean;
  cats: string[] | null; // null = bei allen Kategorien sichtbar
  values: TagValue[];
};

// Alle Felder als Text: "" heißt "nicht ausgefüllt"
export type Fields = {
  playersMin: string;
  playersMax: string;
  social: string;
  fieldL: string;
  fieldW: string;
  duration: string;
  material: string;
  intensity: string;
  ageFrom: string;
  ageTo: string;
  doseUnit: string;
  sets: string;
  amount: string;
  rest: string;
};

export type MediaKind = "start" | "end" | "video";

export type Exercise = {
  id: string;
  name: string;
  synonyms: string;
  short: string;
  cat: string; // Kategorie-ID ("" = keine)
  sub: string; // Unterkategorie-ID
  archived: boolean;
  why: string;
  steps: string[];
  cues: string[];
  errors: string[];
  safety: string;
  notes: string; // intern
  fields: Fields;
  tags: Record<string, string[]>; // Tag-Gruppe → Tag-Werte
  media: Partial<Record<MediaKind, string>>; // Pfade im Storage
  videoLink: string;
  regressions: string[]; // leichtere Übungen
  progressions: string[]; // schwerere Übungen
  variants: string[];
  fav: boolean;
  collections: string[];
  usedInPlans: number; // wie oft in Einheiten verwendet (ab Phase 2)
};

export type Collection = { id: string; name: string; position: number };

export const SOCIAL = ["einzeln", "Partner", "Kleingruppe", "Team"];
export const INTENSITY = ["niedrig", "mittel", "hoch"];
export const DOSE = ["Wiederholungen", "Kontakte", "Distanz", "Zeit"];
export const LINKS = [
  ["regressions", "Regression (leichter)"],
  ["progressions", "Progression (schwerer)"],
  ["variants", "Varianten"],
] as const;
export type LinkKey = (typeof LINKS)[number][0];

export const emptyFields = (): Fields => ({
  playersMin: "",
  playersMax: "",
  social: "",
  fieldL: "",
  fieldW: "",
  duration: "",
  material: "",
  intensity: "",
  ageFrom: "",
  ageTo: "",
  doseUnit: "",
  sets: "",
  amount: "",
  rest: "",
});

export const blankExercise = (): Exercise => ({
  id: crypto.randomUUID(),
  name: "",
  synonyms: "",
  short: "",
  cat: "",
  sub: "",
  archived: false,
  why: "",
  steps: [],
  cues: [],
  errors: [],
  safety: "",
  notes: "",
  fields: emptyFields(),
  tags: {},
  media: {},
  videoLink: "",
  regressions: [],
  progressions: [],
  variants: [],
  fav: false,
  collections: [],
  usedInPlans: 0,
});
