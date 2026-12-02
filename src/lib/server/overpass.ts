import "server-only";
import { UA, UpstreamError } from "./http";
import type { PlaceCategory } from "../types";

const DEFAULT_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

const endpoints = () =>
  process.env.OVERPASS_ENDPOINTS?.split(",").map((s) => s.trim()).filter(Boolean) ?? DEFAULT_ENDPOINTS;

export interface OsmElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

const HIST_FREE = "castle|archaeological_site|ruins|fort|monument|city_gate|manor|tower|citywalls|palace|church|building";
const HIST_NEEDS_WD = "memorial|wayside_cross|wayside_shrine|boundary_stone|milestone|tomb|battlefield";

/** Frammenti di query Overpass per ciascuna categoria. */
function fragments(c: PlaceCategory, a: string): string[] {
  const n = '["name"]';
  switch (c) {
    case "attraction":
      return [
        `nwr${a}["tourism"~"^(attraction|viewpoint)$"]${n};`,
        `nwr${a}["tourism"="artwork"]["wikidata"]${n};`,
      ];
    case "monument":
      return [
        `nwr${a}["historic"~"^(${HIST_FREE})$"]${n};`,
        `nwr${a}["historic"~"^(${HIST_NEEDS_WD})$"]["wikidata"]${n};`,
        `nwr${a}["amenity"="place_of_worship"]["wikidata"]${n};`,
      ];
    case "museum":
      return [`nwr${a}["tourism"~"^(museum|gallery)$"]${n};`];
    case "nature":
      return [
        `nwr${a}["leisure"~"^(park|garden|nature_reserve)$"]${n};`,
        `nwr${a}["natural"~"^(peak|beach|waterfall|spring|cave_entrance)$"]${n};`,
      ];
    case "food":
      return [
        `nwr${a}["amenity"~"^(restaurant|cafe|ice_cream)$"]["cuisine"]${n};`,
        `nwr${a}["amenity"~"^(restaurant|cafe|ice_cream)$"]["wikidata"]${n};`,
        `nwr${a}["amenity"~"^(restaurant|cafe)$"]["website"]["name"]["opening_hours"];`,
      ];
    case "nightlife":
      return [
        `nwr${a}["amenity"~"^(nightclub|casino)$"]${n};`,
        `nwr${a}["amenity"~"^(pub|bar|biergarten)$"]["website"]${n};`,
        `nwr${a}["amenity"~"^(pub|bar)$"]["wikidata"]${n};`,
      ];
    case "shopping":
      return [
        `nwr${a}["shop"~"^(mall|department_store)$"]${n};`,
        `nwr${a}["amenity"="marketplace"]${n};`,
        `nwr${a}["shop"~"^(deli|wine|pastry|confectionery|antiques|books)$"]["wikidata"]${n};`,
      ];
    case "experience":
      return [
        `nwr${a}["tourism"~"^(zoo|aquarium|theme_park)$"]${n};`,
        `nwr${a}["amenity"~"^(theatre|arts_centre|planetarium)$"]${n};`,
        `nwr${a}["leisure"~"^(water_park|miniature_golf|escape_game)$"]${n};`,
      ];
  }
}

export function buildQuery(lat: number, lon: number, radius: number, cats: PlaceCategory[]): string {
  const a = `(around:${radius},${lat},${lon})`;
  const body = cats.flatMap((c) => fragments(c, a)).join("\n  ");
  return `[out:json][timeout:25];\n(\n  ${body}\n);\nout center tags 700;`;
}

/** Esegue la query provando più istanze Overpass pubbliche (sono spesso sature). */
let downUntil = 0;

export async function runOverpass(query: string): Promise<OsmElement[]> {
  if (Date.now() < downUntil) throw new UpstreamError("Overpass temporaneamente escluso (errori recenti)", 503);
  const errors: string[] = [];
  const deadline = Date.now() + 9000; // budget complessivo: meglio una risposta parziale che attese infinite
  for (const ep of endpoints()) {
    if (Date.now() > deadline - 3000) { errors.push("tempo esaurito"); break; }
    try {
      const res = await fetch(ep, {
        method: "POST",
        headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
        body: new URLSearchParams({ data: query }).toString(),
        signal: AbortSignal.timeout(Math.max(1500, Math.min(7000, deadline - Date.now()))),
      });
      const ct = res.headers.get("content-type") ?? "";
      if (!res.ok || !ct.includes("json")) { errors.push(`${new URL(ep).host}: HTTP ${res.status}`); continue; }
      const json = (await res.json()) as { elements?: OsmElement[]; remark?: string };
      if (json.remark && /timed out|out of memory/i.test(json.remark) && !json.elements?.length) { errors.push(`${new URL(ep).host}: ${json.remark}`); continue; }
      return json.elements ?? [];
    } catch (e) {
      errors.push(`${new URL(ep).host}: ${(e as Error).name === "TimeoutError" ? "timeout" : (e as Error).message}`);
    }
  }
  downUntil = Date.now() + 3 * 60_000; // evita di far attendere ogni utente su un servizio già in errore
  throw new UpstreamError(`Overpass non disponibile (${errors.join("; ")})`, 503);
}
