/** Tipi condivisi tra client e server. */

export type PlaceCategory =
  | "attraction" // attrazioni e panorami
  | "monument" // monumenti, luoghi storici, chiese
  | "museum" // musei e gallerie
  | "food" // ristoranti, bar, locali tipici
  | "nightlife"
  | "nature" // parchi, luoghi naturali
  | "shopping"
  | "experience"; // esperienze e attività

export type TripTypeId =
  | "culture" | "history" | "nature" | "relax" | "shopping" | "nightlife"
  | "food" | "adventure" | "romantic" | "family" | "local";

export interface WikiRef { lang: string; title: string; }

export interface Place {
  /** "node-123" | "way-9" | "relation-4" | "wp-it-1510212" */
  id: string;
  name: string;
  lat: number;
  lon: number;
  category: PlaceCategory;
  /** Sottotipo grezzo da OSM, es. "tourism=museum" */
  subtype?: string;
  address?: string;
  openingHours?: string; // formato OSM opening_hours
  /** Gratuito: "free" da tag fee=no; "likely-free" dedotto dalla tipologia; "paid"; "unknown" */
  cost: "free" | "likely-free" | "paid" | "unknown";
  costText?: string;
  website?: string;
  phone?: string;
  cuisine?: string;
  wheelchair?: string;
  wikipedia?: WikiRef;
  wikidata?: string;
  description?: string;
  /** Lingua del testo descrittivo (it/en): mostrata se diversa dall'italiano */
  descriptionLang?: string;
  image?: string;
  /** Durata media visita in minuti: SEMPRE una stima per tipologia */
  durationMin: number;
  /** Segnalazione chiusura da dati OSM (disused, opening_hours=off, ...) */
  closedNote?: string;
  /** Luogo poco noto: nessun riferimento enciclopedico */
  hidden?: boolean;
  /** Punteggio di rilevanza (interno) */
  score: number;
  source: "osm" | "wikipedia" | "osm+wikipedia";
}

export interface City {
  name: string;
  country?: string;
  admin?: string;
  lat: number;
  lon: number;
  timezone?: string;
}

export interface DayPlan {
  /** ISO yyyy-mm-dd */
  date: string;
  /** Ordine dei luoghi (id) */
  items: string[];
}

export interface Trip {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  cities: City[];
  travelers: number;
  budget?: number;
  types: TripTypeId[];
  /** Pool di luoghi candidati recuperati dalle API (cache) */
  places: Record<string, Place>;
  favorites: string[];
  excluded: string[];
  /** Luoghi aggiunti all'itinerario */
  selected: string[];
  days: DayPlan[];
  createdAt: string;
  updatedAt: string;
}

export interface WeatherDay {
  date: string;
  tmax: number;
  tmin: number;
  precipMm: number;
  precipProb?: number;
  code: number;
  kind: "forecast" | "historical";
}

export type TravelMode = "foot" | "car" | "bike";

export interface ChatMessage { role: "user" | "assistant"; content: string; }

export type AiAction =
  | { type: "add_places"; ids: string[]; day?: number }
  | { type: "remove_places"; ids: string[] }
  | { type: "move_place"; id: string; day: number; position?: number }
  | { type: "reorganize" }
  | { type: "exclude_places"; ids: string[] };
