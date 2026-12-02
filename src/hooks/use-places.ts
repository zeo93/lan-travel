"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, qs } from "@/lib/api";
import { loadPool, savePool } from "@/lib/storage";
import type { City, Place, PlaceCategory, TripTypeId } from "@/lib/types";

interface Res { places: Place[]; sources: { osm: boolean; wikipedia: boolean }; warnings: string[]; }

/**
 * Carica i luoghi candidati attorno a una o più città.
 * Mostra subito l'ultima copia in cache (utile offline) e poi aggiorna dalla rete.
 */
export function usePlaces(opts: { key: string; cities: City[]; types?: TripTypeId[]; categories?: PlaceCategory[]; enabled?: boolean }) {
  const { key, cities, types = [], categories, enabled = true } = opts;
  const [places, setPlaces] = useState<Place[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [fromCache, setFromCache] = useState(false);
  const [radius, setRadius] = useState(6000);
  const seq = useRef(0);
  const citySig = cities.map((c) => `${c.lat.toFixed(3)},${c.lon.toFixed(3)}`).join("|");
  const sig = `${citySig}#${types.join(",")}#${categories?.join(",") ?? ""}`;

  const load = useCallback(async (r: number) => {
    if (!cities.length) return;
    const my = ++seq.current;
    setLoading(true); setError(null);
    try {
      const results = await Promise.all(cities.map((c) =>
        api<Res>(`/api/places?${qs({ lat: c.lat, lon: c.lon, radius: r, types: types.join(",") || undefined, cats: categories?.join(",") })}`)));
      if (my !== seq.current) return;
      const map = new Map<string, Place>();
      results.flatMap((x) => x.places).forEach((p) => { if (!map.has(p.id)) map.set(p.id, p); });
      const list = [...map.values()].sort((a, b) => b.score - a.score);
      setPlaces(list); setFromCache(false);
      setWarnings([...new Set(results.flatMap((x) => x.warnings))]);
      if (list.length) savePool(key, list);
    } catch (e) {
      if (my !== seq.current) return;
      setError(e instanceof ApiError ? e.message : "Errore nel caricamento dei luoghi");
    } finally {
      if (my === seq.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, key]);

  useEffect(() => {
    if (!enabled || !cities.length) return;
    const cached = loadPool(key);
    if (cached.length) { setPlaces(cached); setFromCache(true); }
    void load(radius);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, enabled, key]);

  const loadMore = useCallback(() => { const r = Math.min(15000, radius + 3000); setRadius(r); return load(r); }, [radius, load]);
  return { places, loading, error, warnings, fromCache, radius, reload: () => load(radius), loadMore, canLoadMore: radius < 15000 };
}
