import "server-only";
import { DURATION_ESTIMATES, categoryAffinity } from "../constants";
import { haversine } from "../geo";
import type { Place, PlaceCategory, TripTypeId, WikiRef } from "../types";
import { buildQuery, runOverpass, type OsmElement } from "./overpass";
import { nominatimElements } from "./nominatim";
import { geosearch, sitelinks, summaries, type WikiSummary } from "./wikipedia";

/* ───────────── classificazione OSM → categoria ───────────── */

export function classify(t: Record<string, string>): { category: PlaceCategory; subtype: string } | null {
  const a = t.amenity, tr = t.tourism, h = t.historic, l = t.leisure, n = t.natural, s = t.shop;
  if (tr === "museum" || tr === "gallery") return { category: "museum", subtype: `tourism=${tr}` };
  if (tr === "zoo" || tr === "aquarium" || tr === "theme_park") return { category: "experience", subtype: `tourism=${tr}` };
  if (tr === "attraction" || tr === "viewpoint" || tr === "artwork") return { category: "attraction", subtype: `tourism=${tr}` };
  if (h) return { category: "monument", subtype: `historic=${h}` };
  if (a === "place_of_worship") return { category: "monument", subtype: `amenity=place_of_worship` };
  if (l === "park" || l === "garden" || l === "nature_reserve") return { category: "nature", subtype: `leisure=${l}` };
  if (n) return { category: "nature", subtype: `natural=${n}` };
  if (a === "restaurant" || a === "cafe" || a === "ice_cream") return { category: "food", subtype: `amenity=${a}` };
  if (a === "nightclub" || a === "casino" || a === "pub" || a === "bar" || a === "biergarten") return { category: "nightlife", subtype: `amenity=${a}` };
  if (a === "theatre" || a === "arts_centre" || a === "planetarium") return { category: "experience", subtype: `amenity=${a}` };
  if (l === "water_park" || l === "miniature_golf" || l === "escape_game") return { category: "experience", subtype: `leisure=${l}` };
  if (a === "marketplace" || s) return { category: "shopping", subtype: a ? `amenity=${a}` : `shop=${s}` };
  return null;
}

export function estimateDuration(subtype: string, category: PlaceCategory): number {
  for (const [re, m] of DURATION_ESTIMATES) if (re.test(subtype)) return m;
  return { attraction: 45, monument: 30, museum: 90, food: 60, nightlife: 90, nature: 60, shopping: 60, experience: 90 }[category];
}

/** Tipologie tipicamente ad accesso libero. Volutamente prudente: es. i monumenti NON sono dedotti gratuiti (il Colosseo è a pagamento). */
const LIKELY_FREE = /viewpoint|artwork|leisure=park|leisure=garden|place_of_worship|memorial|city_gate|citywalls|waterfall|spring/;

function parseWikipedia(v?: string): WikiRef | undefined {
  const m = v?.match(/^([a-z-]{2,8}):(.+)$/);
  return m ? { lang: m[1], title: m[2] } : undefined;
}

function address(t: Record<string, string>): string | undefined {
  const street = [t["addr:street"], t["addr:housenumber"]].filter(Boolean).join(" ");
  const city = [t["addr:postcode"], t["addr:city"]].filter(Boolean).join(" ");
  return [street, city].filter(Boolean).join(", ") || t["addr:full"] || undefined;
}

export function elementToPlace(e: OsmElement, lang: string): Place | null {
  const t = e.tags ?? {};
  const name = t[`name:${lang}`] ?? t.name;
  const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
  if (!name || lat === undefined || lon === undefined) return null;
  const c = classify(t);
  if (!c) return null;

  let cost: Place["cost"] = "unknown";
  let costText: string | undefined;
  if (t.fee === "no") cost = "free";
  else if (t.fee === "yes" || t.charge) { cost = "paid"; costText = t.charge; }
  else if (LIKELY_FREE.test(c.subtype) && t.fee !== "yes") cost = "likely-free";

  let closedNote: string | undefined;
  if (t.opening_hours === "off") closedNote = "Segnalato come chiuso su OpenStreetMap";
  else if (t["opening_hours:signed"] === "no" && /chius/i.test(t.note ?? "")) closedNote = t.note;
  else if (t.seasonal === "yes" || t.seasonal === "summer" || t.seasonal === "winter") closedNote = "Apertura stagionale: verifica le date";

  const wikipedia = parseWikipedia(t.wikipedia);
  const wikidata = t.wikidata;
  return {
    id: `${e.type}-${e.id}`,
    name, lat, lon,
    category: c.category,
    subtype: c.subtype,
    address: address(t),
    openingHours: t.opening_hours === "off" ? undefined : t.opening_hours,
    cost, costText,
    website: t.website ?? t["contact:website"],
    phone: t.phone ?? t["contact:phone"],
    cuisine: t.cuisine?.replace(/_/g, " ").replace(/;/g, ", "),
    wheelchair: t.wheelchair,
    wikipedia, wikidata,
    durationMin: estimateDuration(c.subtype, c.category),
    closedNote,
    hidden: !wikidata && !wikipedia && ["attraction", "monument", "nature", "experience"].includes(c.category),
    score: 0,
    source: "osm",
  };
}

/* ───────────── Wikipedia-only: classificazione per parole chiave ───────────── */

const EXCLUDE = /\b(strada|via urbana|street|road|avenue|congregazione|istituto|casa provinciale|parrocchia|diocesi|associazione|fondazione|stazione|fermata|linea ferroviaria|autostrada|strada statale|aeroporto|ospedale|liceo|scuola|università|ministero|ambasciata|quartiere|rione|frazione|municipio|comune|società|squadra|club|azienda|casa editrice|railway station|metro station|airport|hospital|school|university|neighbourhood|district|municipality)\b/i;
const KW: [RegExp, PlaceCategory, string][] = [
  [/\b(museo|museum|galleria|gallery|pinacoteca)\b/i, "museum", "tourism=museum"],
  [/\b(parco|giardino|giardini|riserva|lago|park|garden|gardens|lake|reserve|cascata|spiaggia)\b/i, "nature", "leisure=park"],
  [/\b(chiesa|basilica|cattedrale|duomo|abbazia|monastero|tempio|church|cathedral|abbey|temple|sinagoga|moschea|mosque)\b/i, "monument", "amenity=place_of_worship"],
  [/\b(castello|palazzo|villa|fortezza|rocca|arco|colonna|fontana|mura|torre|obelisco|anfiteatro|terme|catacombe|foro|mausoleo|castle|palace|fort|arch|fountain|tower|walls|amphitheatre|monument|memorial|ruins|rovine|sito archeologico)\b/i, "monument", "historic=monument"],
  [/\b(piazza|ponte|mercato|square|bridge|market|belvedere|panorama|lungomare)\b/i, "attraction", "tourism=attraction"],
  [/\b(teatro|opera|theatre|theater|stadio|acquario|zoo)\b/i, "experience", "amenity=theatre"],
];

const TITLE_EXCLUDE = /^(via|viale|vicolo|strada|corso|largo|vicus|clivus|salita|lungotevere|casa|istituto|collegio|convitto)\b/i;

export function classifyWiki(title: string, extract = ""): { category: PlaceCategory; subtype: string } | null {
  if (TITLE_EXCLUDE.test(title)) return null;
  const head = `${title}. ${extract.slice(0, 220)}`;
  if (EXCLUDE.test(extract.slice(0, 160))) return null;
  for (const [re, category, subtype] of KW) if (re.test(head)) return { category, subtype };
  return null;
}

/* ───────────── fusione e ranking ───────────── */

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

function sameEntity(a: Place, b: Place): boolean {
  if (a.wikidata && a.wikidata === b.wikidata) return true;
  const d = haversine(a, b);
  if (d > 220) return false;
  const na = norm(a.name), nb = norm(b.name);
  return na === nb || (na.length > 5 && nb.includes(na)) || (nb.length > 5 && na.includes(nb));
}

export interface SearchParams {
  lat: number; lon: number; radius: number;
  categories: PlaceCategory[];
  types?: TripTypeId[];
  lang?: string;
}

export interface SearchResult {
  places: Place[];
  sources: { osm: boolean; wikipedia: boolean };
  warnings: string[];
}

function rank(p: Place, c: { lat: number; lon: number }, radius: number, types: TripTypeId[]): number {
  let s = 1;
  if (p.wikidata) s += 3;
  if (p.wikipedia) s += 2;
  if (p.description) {
    s += 1 + Math.min(p.description.length / 450, 1.5); // voci più sviluppate = luoghi più noti
    if (/UNESCO|patrimonio dell'umanit|World Heritage/i.test(p.description)) s += 1.5;
  }
  if (p.image) s += 1;
  if (p.website) s += 0.5;
  if (p.openingHours) s += 0.3;
  if (/tourism=attraction/.test(p.subtype ?? "")) s += 1;
  s += categoryAffinity(types, p.category) * 0.4;
  s -= (haversine(p, c) / radius) * 1.5;
  return Math.round(s * 100) / 100;
}

/** Overpass (completo); se non risponde, ripiego su Nominatim (stessi dati OSM, meno risultati). */
async function osmElements(p: SearchParams, warnings: string[]): Promise<OsmElement[]> {
  try {
    return await runOverpass(buildQuery(p.lat, p.lon, p.radius, p.categories));
  } catch (e) {
    const els = await nominatimElements(p.lat, p.lon, p.radius, p.categories, p.lang ?? "it");
    warnings.push("Servizio dati OpenStreetMap principale sovraccarico: mostro un sottoinsieme (ristoranti, locali, musei, parchi). Orari e prezzi compaiono solo dove disponibili.");
    return els;
  }
}

const CAP: Record<PlaceCategory, number> = { attraction: 40, monument: 45, museum: 35, nature: 30, food: 40, nightlife: 25, shopping: 20, experience: 25 };

async function run(params: SearchParams): Promise<SearchResult> {
  const lang = params.lang ?? "it";
  const { lat, lon, radius } = params;
  const warnings: string[] = [];
  const wantsWiki = params.categories.some((c) => ["attraction", "monument", "museum", "nature", "experience"].includes(c));

  const [osm, wiki] = await Promise.allSettled([
    osmElements(params, warnings),
    wantsWiki ? geosearch(lang, lat, lon, radius, 80) : Promise.resolve([]),
  ]);

  let places: Place[] = [];
  const sources = { osm: osm.status === "fulfilled", wikipedia: wiki.status === "fulfilled" && wantsWiki };
  if (osm.status === "fulfilled") {
    const seen = new Set<string>();
    for (const e of osm.value) {
      const p = elementToPlace(e, lang);
      if (!p || seen.has(p.id)) continue;
      seen.add(p.id);
      places.push(p);
    }
  } else warnings.push("OpenStreetMap (Overpass) al momento non risponde: ristoranti, orari e prezzi potrebbero mancare. Riprova tra poco.");
  if (wiki.status === "rejected" && wantsWiki) warnings.push("Wikipedia non raggiungibile: descrizioni e foto limitate.");

  // arricchimento tramite Wikipedia
  const enrichTargets = new Map<string, Place[]>(); // "lang|title" → places
  const wikidataOnly: Place[] = [];
  const topOsm = [...places].sort((a, b) => Number(!!b.wikidata) - Number(!!a.wikidata)).slice(0, 90);
  for (const p of topOsm) {
    if (p.wikipedia) {
      const k = `${p.wikipedia.lang}|${p.wikipedia.title}`;
      enrichTargets.set(k, [...(enrichTargets.get(k) ?? []), p]);
    } else if (p.wikidata) wikidataOnly.push(p);
  }
  if (wikidataOnly.length) {
    const links = await sitelinks([...new Set(wikidataOnly.map((p) => p.wikidata!))], lang);
    for (const p of wikidataOnly) {
      const l = links[p.wikidata!];
      if (!l) continue;
      p.wikipedia = { lang: l.lang, title: l.title };
      const k = `${l.lang}|${l.title}`;
      enrichTargets.set(k, [...(enrichTargets.get(k) ?? []), p]);
    }
  }
  const byLang = new Map<string, string[]>();
  for (const k of enrichTargets.keys()) {
    const [l, ...rest] = k.split("|");
    byLang.set(l, [...(byLang.get(l) ?? []), rest.join("|")]);
  }
  const wikiHits = wiki.status === "fulfilled" ? wiki.value : [];
  const [fromTitles, fromGeo] = await Promise.all([
    Promise.all([...byLang.entries()].map(([l, titles]) => summaries(l, { titles }))).then((a) => a.flat()),
    wikiHits.length ? summaries(lang, { pageids: wikiHits.slice(0, 60).map((h) => h.pageid) }) : Promise.resolve([] as WikiSummary[]),
  ]);
  for (const s of fromTitles) {
    const targets = enrichTargets.get(`${s.lang}|${s.title}`) ?? [];
    for (const p of targets) applyWiki(p, s);
  }
  // alcune pagine vengono ridenominate (redirect): ricerca per titolo normalizzato
  const sByTitle = new Map(fromTitles.map((s) => [norm(s.title), s]));
  for (const targets of enrichTargets.values()) for (const p of targets) if (!p.description && p.wikipedia) {
    const s = sByTitle.get(norm(p.wikipedia.title));
    if (s) applyWiki(p, s);
  }

  // luoghi presenti solo su Wikipedia
  for (const s of fromGeo) {
    const hit = wikiHits.find((h) => h.pageid === s.pageid);
    if (!hit) continue;
    const existing = places.find((p) => (p.wikidata && p.wikidata === s.wikidata) || (p.wikipedia && norm(p.wikipedia.title) === norm(s.title) && p.wikipedia.lang === lang));
    if (existing) { applyWiki(existing, s); continue; }
    const cl = classifyWiki(s.title, s.extract);
    if (!cl || !params.categories.includes(cl.category)) continue;
    const candidate: Place = {
      id: `wp-${lang}-${s.pageid}`, name: s.title.replace(/\s*\(.+\)$/, ""), lat: hit.lat, lon: hit.lon,
      category: cl.category, subtype: cl.subtype, cost: "unknown",
      wikipedia: { lang, title: s.title }, wikidata: s.wikidata, durationMin: estimateDuration(cl.subtype, cl.category),
      score: 0, source: "wikipedia",
    };
    applyWiki(candidate, s);
    const dup = places.find((p) => sameEntity(p, candidate));
    if (dup) { applyWiki(dup, s); if (!dup.wikipedia) dup.wikipedia = candidate.wikipedia; if (!dup.wikidata) dup.wikidata = s.wikidata; continue; }
    places.push(candidate);
  }
  for (const p of places) {
    if (p.wikipedia && p.source === "osm") p.source = "osm+wikipedia";
    if (p.wikipedia || p.wikidata) p.hidden = false;
  }

  const center = { lat, lon };
  for (const p of places) p.score = rank(p, center, radius, params.types ?? []);

  // tetto per categoria, ordinati per rilevanza
  const out: Place[] = [];
  for (const c of params.categories) {
    out.push(...places.filter((p) => p.category === c).sort((a, b) => b.score - a.score).slice(0, CAP[c]));
  }
  return { places: out, sources, warnings };
}

function applyWiki(p: Place, s: WikiSummary) {
  if (s.extract && !p.description) { p.description = s.extract; p.descriptionLang = s.lang; }
  if (s.thumbnail && !p.image) p.image = s.thumbnail;
  if (!p.wikipedia) p.wikipedia = { lang: s.lang, title: s.title };
  if (!p.wikidata && s.wikidata) p.wikidata = s.wikidata;
}

const cache = new Map<string, { at: number; ttl: number; v: Promise<SearchResult> }>();

/**
 * Cerca luoghi reali attorno a una coordinata.
 * Risultati completi: cache 3 h. Risultati parziali (una fonte non risponde): solo 45 s,
 * così un guasto temporaneo non resta "appiccicato".
 */
export async function searchPlaces(params: SearchParams): Promise<SearchResult> {
  const key = `${params.lat.toFixed(3)}|${params.lon.toFixed(3)}|${params.radius}|${[...params.categories].sort().join(",")}|${params.lang ?? "it"}|${[...(params.types ?? [])].sort().join(",")}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.v;
  const entry = { at: Date.now(), ttl: 3 * 3600_000, v: run(params) };
  cache.set(key, entry);
  if (cache.size > 80) cache.delete(cache.keys().next().value as string);
  try {
    const r = await entry.v;
    if (!r.sources.osm || r.warnings.some((w) => /Wikipedia/.test(w)) || !r.places.length) entry.ttl = 45_000;
    else if (r.warnings.length) entry.ttl = 20 * 60_000; // ripiego Nominatim: riprova Overpass dopo 20 min
    return r;
  } catch (e) {
    cache.delete(key);
    throw e;
  }
}
