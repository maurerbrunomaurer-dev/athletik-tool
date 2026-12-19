"use client";
// PDF-Knopf: fragt erst, ob das PDF hell (zum Drucken) oder dunkel (zum Anschauen) sein soll
import { useUI } from "@/lib/ui";
import type { Look } from "@/lib/pdf";

export function PdfButton({ make }: { make: (look: Look) => Promise<void> }) {
  const { ask, toast } = useUI();
  async function onClick() {
    const look = await ask<Look | null>("PDF herunterladen", <p>Hell eignet sich zum Ausdrucken, dunkel zum Anschauen am Bildschirm oder zum Verschicken.</p>, [
      { label: "Abbrechen", value: null },
      { label: "Dunkel", value: "dark" },
      { label: "Hell", value: "light", cls: "pri" },
    ]);
    if (!look) return;
    try {
      await make(look);
    } catch (err) {
      console.error(err);
      toast("PDF konnte nicht erstellt werden.");
    }
  }
  return <button className="btn sm" onClick={onClick}>PDF</button>;
}
