import type { Metadata } from "next";
import { TagManager } from "@/components/TagManager";

export const metadata: Metadata = { title: "Tags verwalten – Übungsbibliothek" };

export default function TagsPage() {
  return <TagManager />;
}
