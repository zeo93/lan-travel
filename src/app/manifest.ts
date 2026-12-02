import type { MetadataRoute } from "next";
import { BASE } from "@/lib/base";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AI Travel Planner",
    short_name: "Travel Planner",
    description: "Pianifica viaggi con luoghi reali, mappa e itinerario intelligente.",
    start_url: `${BASE}/`,
    scope: `${BASE}/`,
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f6f3",
    theme_color: "#0f766e",
    lang: "it",
    categories: ["travel", "navigation"],
    icons: [
      { src: `${BASE}/icons/192`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `${BASE}/icons/512`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `${BASE}/icons/512`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
