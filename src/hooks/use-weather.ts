"use client";
import { useEffect, useState } from "react";
import { api, ApiError, qs } from "@/lib/api";
import type { City, WeatherDay } from "@/lib/types";

export function useWeather(city: City | undefined, start: string, end: string) {
  const [days, setDays] = useState<WeatherDay[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!city) return;
    let dead = false;
    setLoading(true); setError(null);
    api<{ days: WeatherDay[] }>(`/api/weather?${qs({ lat: city.lat, lon: city.lon, start, end })}`)
      .then((r) => !dead && setDays(r.days))
      .catch((e) => !dead && setError(e instanceof ApiError ? e.message : "Meteo non disponibile"))
      .finally(() => !dead && setLoading(false));
    return () => { dead = true; };
  }, [city?.lat, city?.lon, start, end]); // eslint-disable-line react-hooks/exhaustive-deps
  return { days, loading, error };
}
