import "server-only";
import type { PlaceCategory } from "../types";
import { fetchJson } from "./http";
import type { OsmElement } from "./overpass";

/**
 * Ripiego quando Overpass non risponde: Nominatim (stessi dati OpenStreetMap) con tag estesi
 * (orari, sito, cucina…). Policy d'uso: max 1 richiesta/secondo, User-Agent identificabile, risultati in cache.
 */
const TERMS: Partial<Record<PlaceCategory, string[]>> = {
  food: ["restaurant", "cafe"],
  nightlife: ["bar", "nightclub"],
  museum: ["museum"],
  nature: ["park"],
  shopping: ["marketplace"],
  experience: ["theatre"],
};

interface Hit {
  osm_type: "node" | "way" | "relation";
  osm_id: number;
  lat: string; lon: string;
  category: string; type: string;
  name?: string;
  display_name: string;
  address?: Record<string, string>;
  extratags?: Record<string, string>;
}

let last = 0;
async function throttle() {
  const wait = last + 1100 - Date.now();
  last = Math.max(Date.now(), last) + (wait > 0 ? wait : 0);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}

export async function nominatimElements(lat: number, lon: number, radius: number, cats: PlaceCategory[], lang: string): Promise<OsmElement[]> {
  const dLat = radius / 111_000, dLon = radius / (111_000 * Math.cos((lat * Math.PI) / 180));
  const viewbox = `${(lon - dLon).toFixed(5)},${(lat + dLat).toFixed(5)},${(lon + dLon).toFixed(5)},${(lat - dLat).toFixed(5)}`;
  const terms = cats.flatMap((c) => TERMS[c] ?? []);
  const out = new Map<string, OsmElement>();
  let okCalls = 0;
  for (const term of terms) {
    try {
      await throttle();
      const hits = await fetchJson<Hit[]>(
        `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ format: "jsonv2", extratags: "1", addressdetails: "1", limit: "40", bounded: "1", viewbox, q: term, "accept-language": lang })}`,
        { timeoutMs: 8000, retries: 0 },
      );
      okCalls++;
      for (const h of hits) {
        const a = h.address ?? {};
        const tags: Record<string, string> = { ...(h.extratags ?? {}), [h.category]: h.type };
        const name = h.name || h.display_name.split(",")[0];
        if (!name) continue;
        tags.name = name;
        if (a.road) tags["addr:street"] = a.road;
        if (a.house_number) tags["addr:housenumber"] = a.house_number;
        if (a.postcode) tags["addr:postcode"] = a.postcode;
        const city = a.city ?? a.town ?? a.village;
        if (city) tags["addr:city"] = city;
        out.set(`${h.osm_type}-${h.osm_id}`, { type: h.osm_type, id: h.osm_id, lat: Number(h.lat), lon: Number(h.lon), tags });
      }
    } catch { /* si prosegue con le altre ricerche */ }
  }
  if (terms.length && !okCalls) throw new Error("Nominatim non disponibile");
  return [...out.values()];
}
