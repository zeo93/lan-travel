import "server-only";
import type { City } from "../types";
import { fetchJson, memo } from "./http";

interface Hit { name: string; latitude: number; longitude: number; country?: string; admin1?: string; timezone?: string; feature_code?: string; population?: number; }

export const geocode = memo(
  24 * 3600_000,
  (q: string, lang: string) => `${q.toLowerCase()}|${lang}`,
  async (q: string, lang = "it"): Promise<City[]> => {
    const j = await fetchJson<{ results?: Hit[] }>(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=${lang}&format=json`,
    );
    return (j.results ?? []).map((r) => ({
      name: r.name, country: r.country, admin: r.admin1, lat: r.latitude, lon: r.longitude, timezone: r.timezone,
    }));
  },
);
