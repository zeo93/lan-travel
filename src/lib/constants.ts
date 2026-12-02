import type { PlaceCategory, TripTypeId } from "./types";

export const CATEGORY_META: Record<PlaceCategory, { label: string; plural: string; color: string; emoji: string }> = {
  attraction: { label: "Attrazione", plural: "Attrazioni", color: "#0ea5e9", emoji: "🎡" },
  monument: { label: "Monumento", plural: "Monumenti e storia", color: "#b45309", emoji: "🏛️" },
  museum: { label: "Museo", plural: "Musei e mostre", color: "#7c3aed", emoji: "🖼️" },
  food: { label: "Ristorazione", plural: "Cibo e locali", color: "#e11d48", emoji: "🍝" },
  nightlife: { label: "Vita notturna", plural: "Vita notturna", color: "#4338ca", emoji: "🍸" },
  nature: { label: "Natura", plural: "Parchi e natura", color: "#16a34a", emoji: "🌿" },
  shopping: { label: "Shopping", plural: "Shopping", color: "#db2777", emoji: "🛍️" },
  experience: { label: "Esperienza", plural: "Esperienze", color: "#ea580c", emoji: "✨" },
};

export const CATEGORY_ORDER: PlaceCategory[] = [
  "attraction", "monument", "museum", "nature", "food", "experience", "shopping", "nightlife",
];

export const TRIP_TYPES: { id: TripTypeId; label: string; emoji: string; categories: PlaceCategory[] }[] = [
  { id: "culture", label: "Cultura e arte", emoji: "🎨", categories: ["museum", "monument", "attraction"] },
  { id: "history", label: "Storia e monumenti", emoji: "🏛️", categories: ["monument", "museum", "attraction"] },
  { id: "nature", label: "Natura e paesaggi", emoji: "🏞️", categories: ["nature", "attraction", "experience"] },
  { id: "relax", label: "Relax", emoji: "🧘", categories: ["nature", "food", "attraction"] },
  { id: "shopping", label: "Shopping", emoji: "🛍️", categories: ["shopping", "food"] },
  { id: "nightlife", label: "Vita notturna", emoji: "🌃", categories: ["nightlife", "food"] },
  { id: "food", label: "Gastronomia", emoji: "🍕", categories: ["food", "shopping", "experience"] },
  { id: "adventure", label: "Avventura", emoji: "🧗", categories: ["experience", "nature", "attraction"] },
  { id: "romantic", label: "Viaggio romantico", emoji: "💞", categories: ["attraction", "food", "nature", "monument"] },
  { id: "family", label: "Viaggio in famiglia", emoji: "👨‍👩‍👧", categories: ["nature", "experience", "attraction", "museum"] },
  { id: "local", label: "Esperienze locali", emoji: "🧭", categories: ["food", "experience", "shopping", "attraction"] },
];

/** Categorie da caricare in base ai tipi di viaggio scelti (sempre le principali). */
export function categoriesForTypes(types: TripTypeId[]): PlaceCategory[] {
  const set = new Set<PlaceCategory>(["attraction", "monument", "museum", "food"]);
  for (const t of types) TRIP_TYPES.find((x) => x.id === t)?.categories.forEach((c) => set.add(c));
  return CATEGORY_ORDER.filter((c) => set.has(c));
}

/** Peso di una categoria per le preferenze dell'utente (usato nel ranking). */
export function categoryAffinity(types: TripTypeId[], c: PlaceCategory): number {
  if (!types.length) return 0;
  let a = 0;
  for (const t of types) {
    const idx = TRIP_TYPES.find((x) => x.id === t)?.categories.indexOf(c) ?? -1;
    if (idx >= 0) a += 3 - Math.min(idx, 2);
  }
  return a;
}

/** Durata media (minuti) per sottotipo OSM: STIME editoriali, non dati misurati. */
export const DURATION_ESTIMATES: [RegExp, number][] = [
  [/museum/, 120], [/gallery/, 75], [/theme_park/, 300], [/zoo/, 180], [/aquarium/, 120],
  [/castle|fort/, 90], [/archaeological/, 90], [/cathedral|basilica/, 45],
  [/place_of_worship/, 30], [/viewpoint/, 25], [/artwork/, 10], [/monument|memorial|city_gate/, 20],
  [/ruins/, 40], [/park|garden/, 60], [/nature_reserve/, 120], [/beach/, 120], [/peak|waterfall/, 90],
  [/restaurant/, 75], [/cafe|ice_cream/, 30], [/bar|pub|biergarten/, 50], [/nightclub/, 120],
  [/mall|department_store/, 90], [/marketplace/, 60], [/attraction/, 45],
];

export const MODE_LABEL = { foot: "A piedi", car: "In auto", bike: "In bici" } as const;
