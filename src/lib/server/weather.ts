import "server-only";
import { addDays, daysBetween, todayISO } from "../dates";
import type { WeatherDay } from "../types";
import { fetchJson, memo } from "./http";

interface Daily {
  time: string[]; temperature_2m_max: number[]; temperature_2m_min: number[];
  precipitation_sum: number[]; weather_code: number[]; precipitation_probability_max?: number[];
}

/**
 * Previsioni reali (Open-Meteo) fino a 16 giorni; oltre, dati storici dello stesso periodo
 * dell'anno precedente (chiaramente contrassegnati come tali).
 */
export const getWeather = memo(
  3 * 3600_000,
  (lat: number, lon: number, start: string, end: string) => `${lat.toFixed(2)}|${lon.toFixed(2)}|${start}|${end}`,
  async (lat: number, lon: number, start: string, end: string): Promise<WeatherDay[]> => {
    const today = todayISO();
    const horizon = addDays(today, 15);
    const out: WeatherDay[] = [];
    const fStart = start < today ? today : start;
    const fEnd = end > horizon ? horizon : end;

    if (fStart <= fEnd) {
      const j = await fetchJson<{ daily: Daily }>(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,weather_code&timezone=auto&start_date=${fStart}&end_date=${fEnd}`,
      );
      j.daily.time.forEach((d, i) => out.push({
        date: d, tmax: j.daily.temperature_2m_max[i], tmin: j.daily.temperature_2m_min[i],
        precipMm: j.daily.precipitation_sum[i], precipProb: j.daily.precipitation_probability_max?.[i],
        code: j.daily.weather_code[i], kind: "forecast",
      }));
    }
    // giorni oltre l'orizzonte → storico anno scorso
    const rest = end > horizon ? (start > horizon ? start : addDays(horizon, 1)) : null;
    if (rest && rest <= end && daysBetween(rest, end) <= 60) {
      const shift = (d: string) => `${Number(d.slice(0, 4)) - 1}${d.slice(4)}`;
      try {
        const j = await fetchJson<{ daily: Daily }>(
          `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weather_code&timezone=auto&start_date=${shift(rest)}&end_date=${shift(end)}`,
        );
        j.daily.time.forEach((d, i) => out.push({
          date: `${Number(d.slice(0, 4)) + 1}${d.slice(4)}`, tmax: j.daily.temperature_2m_max[i], tmin: j.daily.temperature_2m_min[i],
          precipMm: j.daily.precipitation_sum[i], code: j.daily.weather_code[i], kind: "historical",
        }));
      } catch { /* storico non disponibile */ }
    }
    return out.filter((d) => d.date >= start && d.date <= end).sort((a, b) => a.date.localeCompare(b.date));
  },
);
