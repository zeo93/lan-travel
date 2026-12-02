import "server-only";
import type { TravelMode } from "../types";
import { fetchJson } from "./http";

/** Profili del servizio OSRM di OpenStreetMap Germania (il demo project-osrm.org supporta solo l'auto). */
const BASE: Record<TravelMode, string> = {
  foot: "https://routing.openstreetmap.de/routed-foot",
  bike: "https://routing.openstreetmap.de/routed-bike",
  car: "https://routing.openstreetmap.de/routed-car",
};

export interface RouteResult {
  distance: number;
  duration: number;
  geometry: [number, number][]; // [lat, lon]
  legs: { distance: number; duration: number }[];
}

export async function route(points: { lat: number; lon: number }[], mode: TravelMode): Promise<RouteResult> {
  const coords = points.map((p) => `${p.lon.toFixed(6)},${p.lat.toFixed(6)}`).join(";");
  const j = await fetchJson<{
    code: string;
    routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] }; legs: { distance: number; duration: number }[] }[];
  }>(`${BASE[mode]}/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=false`, { timeoutMs: 15000 });
  const r = j.routes?.[0];
  if (j.code !== "Ok" || !r) throw new Error("Nessun percorso trovato");
  return {
    distance: r.distance, duration: r.duration,
    geometry: r.geometry.coordinates.map(([lon, lat]) => [lat, lon]),
    legs: r.legs.map((l) => ({ distance: l.distance, duration: l.duration })),
  };
}
