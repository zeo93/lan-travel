import type { Trip } from "./types";

/**
 * Condivisione tramite link senza backend: l'itinerario (solo luoghi selezionati) viene
 * compresso (gzip) e codificato nell'URL. Con Supabase si può usare anche un token breve.
 */
const b64 = (u8: Uint8Array) => btoa(String.fromCharCode(...u8)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export type SharedTrip = Omit<Trip, "favorites" | "excluded" | "createdAt" | "updatedAt"> & { createdAt?: string; updatedAt?: string };

export function slimTrip(t: Trip): SharedTrip {
  const places = Object.fromEntries(t.selected.filter((id) => t.places[id]).map((id) => {
    const { description, ...p } = t.places[id];
    return [id, { ...p, description: description?.slice(0, 400) }];
  }));
  return { id: t.id, name: t.name, startDate: t.startDate, endDate: t.endDate, cities: t.cities, travelers: t.travelers, budget: t.budget, types: t.types, places, selected: t.selected, days: t.days };
}

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const out = new Response(new Blob([data as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

export async function encodeTrip(t: Trip): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify(slimTrip(t)));
  if (typeof CompressionStream === "undefined") return "r." + b64(raw);
  return "z." + b64(await pipe(raw, new CompressionStream("gzip")));
}

export async function decodeTrip(s: string): Promise<SharedTrip> {
  const [kind, body] = [s.slice(0, 1), s.slice(2)];
  const bytes = unb64(body);
  const raw = kind === "z" ? await pipe(bytes, new DecompressionStream("gzip")) : bytes;
  return JSON.parse(new TextDecoder().decode(raw)) as SharedTrip;
}
