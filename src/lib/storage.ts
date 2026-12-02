import type { Place, Trip } from "./types";

/** Persistenza locale (localStorage) con gestione sicura di quota e SSR. */
const hasLS = () => typeof window !== "undefined" && !!window.localStorage;

export function lsGet<T>(key: string, fallback: T): T {
  if (!hasLS()) return fallback;
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch { return fallback; }
}

export function lsSet(key: string, value: unknown): boolean {
  if (!hasLS()) return false;
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

export const lsDel = (key: string) => { if (hasLS()) localStorage.removeItem(key); };

const tripsKey = (owner: string) => `tp:trips:${owner}`;
export const loadLocalTrips = (owner: string) => lsGet<Trip[]>(tripsKey(owner), []);
export const saveLocalTrips = (owner: string, trips: Trip[]) => lsSet(tripsKey(owner), trips);
export const clearLocalTrips = (owner: string) => lsDel(tripsKey(owner));

/** Pool dei luoghi candidati (cache per la modalità offline). Mantiene al massimo 6 viaggi. */
export function savePool(tripId: string, places: Place[]) {
  const idx = lsGet<string[]>("tp:pool:index", []).filter((x) => x !== tripId);
  idx.push(tripId);
  while (idx.length > 6) lsDel(`tp:pool:${idx.shift()}`);
  lsSet("tp:pool:index", idx);
  if (!lsSet(`tp:pool:${tripId}`, places)) lsDel(`tp:pool:${tripId}`);
}
export const loadPool = (tripId: string) => lsGet<Place[]>(`tp:pool:${tripId}`, []);
