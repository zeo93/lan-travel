import { describeHours, openStatusFor } from "./openingHours";
import type { Place } from "./types";

export function costLabel(p: Place): { text: string; tone: "ok" | "neutral" | "warn" } {
  switch (p.cost) {
    case "free": return { text: "Gratuito", tone: "ok" };
    case "likely-free": return { text: "Probabilmente gratuito", tone: "ok" };
    case "paid": return { text: p.costText ? `A pagamento · ${p.costText}` : "A pagamento", tone: "warn" };
    default: return { text: "Prezzo non disponibile", tone: "neutral" };
  }
}

export function hoursLabel(p: Place, isoDate?: string): { text: string; tone: "ok" | "warn" | "neutral" } {
  if (p.closedNote) return { text: p.closedNote, tone: "warn" };
  if (!p.openingHours) return { text: "Orari non disponibili", tone: "neutral" };
  if (isoDate) {
    const s = openStatusFor(p.openingHours, isoDate);
    if (s.kind === "closed") return { text: "Chiuso in questo giorno", tone: "warn" };
    if (s.kind === "open") {
      const iv = s.intervals.map(([a, b]) => `${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}–${String(Math.floor((b % 1440) / 60)).padStart(2, "0")}:${String(b % 60).padStart(2, "0")}`);
      return { text: iv.join(", "), tone: "ok" };
    }
  }
  return { text: describeHours(p.openingHours) ?? "", tone: "neutral" };
}

export const mapsLink = (p: { lat: number; lon: number; name?: string }, mode: "walking" | "driving" | "bicycling" | "transit" = "walking") =>
  `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}&travelmode=${mode}`;

export const osmLink = (p: { id: string; lat: number; lon: number }) => {
  const m = p.id.match(/^(node|way|relation)-(\d+)$/);
  return m ? `https://www.openstreetmap.org/${m[1]}/${m[2]}` : `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=18/${p.lat}/${p.lon}`;
};

export const wikiLink = (p: Place) => (p.wikipedia ? `https://${p.wikipedia.lang}.wikipedia.org/wiki/${encodeURIComponent(p.wikipedia.title.replace(/ /g, "_"))}` : undefined);
