import type { Metadata } from "next";
import { PlanPage } from "@/components/plan/PlanPage";

export const metadata: Metadata = { title: "Trainingsplanung – Übungsbibliothek" };

export default function PlanningPage() {
  return <PlanPage />;
}
