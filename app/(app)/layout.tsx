// Rahmen für alle Seiten nach dem Login: Daten, Oberflächen-Zustand, Kopfzeile und Seitenblatt
import { DataProvider } from "@/lib/data";
import { UIProvider } from "@/lib/ui";
import { Header } from "@/components/Header";
import { SheetHost } from "@/components/SheetHost";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <DataProvider>
      <UIProvider>
        <Header />
        {children}
        <SheetHost />
      </UIProvider>
    </DataProvider>
  );
}
