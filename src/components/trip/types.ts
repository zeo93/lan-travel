import type { Place, Trip, WeatherDay } from "@/lib/types";

/** Proprietà condivise dalle sezioni della pagina viaggio. */
export interface TripTabProps {
  trip: Trip;
  /** Aggiorna il viaggio con una funzione pura */
  update: (fn: (t: Trip) => Trip) => void;
  /** Risolve un luogo dal pool o dal viaggio */
  lookup: (id: string) => Place | undefined;
  pool: Place[];
  weather: WeatherDay[];
}
