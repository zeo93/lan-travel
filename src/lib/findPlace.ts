import { loadPool, lsGet } from "./storage";
import type { Place, Trip } from "./types";

/** Cerca un luogo nel viaggio, poi nella cache dei pool locali. */
export function findPlace(id: string, trip?: Trip): Place | undefined {
  const t = trip?.places[id];
  if (t) return t;
  const keys = [trip?.id, "explore", ...lsGet<string[]>("tp:pool:index", [])].filter(Boolean) as string[];
  for (const k of keys) {
    const p = loadPool(k).find((x) => x.id === id);
    if (p) return p;
  }
  return undefined;
}
