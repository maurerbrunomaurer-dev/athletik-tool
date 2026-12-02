import type { Metadata } from "next";

export const metadata: Metadata = { title: "Trainingsplanung – Übungsbibliothek" };

// Phase 2 und 3 – die Tabellen dafür gibt es schon in der Datenbank.
export default function PlanningPage() {
  return (
    <section className="soonpage">
      <h2>Trainingsplanung kommt bald</h2>
      <p>Hier entstehen in den nächsten Phasen deine Einheiten und Programme. Die Übungen aus der Bibliothek werden dort verknüpft, nicht kopiert.</p>
      <ul>
        <li>Einheiten mit Abschnitten, Minuten und Zeitbalken</li>
        <li>Übungen aus der Bibliothek per Drag &amp; Drop, mit eigener Dosierung</li>
        <li>Strukturvorlagen, z. B. „U14 Standard, 75 min“</li>
        <li>Programme mit Blöcken, Wochenplan, Wochenzielen und PDF</li>
        <li>Teams, Spieltage mit MD-Abstand und Feedback (sRPE)</li>
      </ul>
    </section>
  );
}
