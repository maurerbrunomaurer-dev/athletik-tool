// Web-App-Manifest: damit die App auf iPhone/iPad als Symbol auf den Home-Bildschirm kann
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Übungsbibliothek",
    short_name: "Übungen",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#c13d27",
    lang: "de",
  };
}
