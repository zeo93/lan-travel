const R = 6371000;
const rad = (d: number) => (d * Math.PI) / 180;

export interface LL { lat: number; lon: number; }

/** Distanza in metri (haversine). */
export function haversine(a: LL, b: LL): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Distanza stradale approssimata = linea d'aria × 1.3. */
export const roadDistance = (a: LL, b: LL) => haversine(a, b) * 1.3;

const SPEED_KMH = { foot: 4.5, bike: 14, car: 25 } as const;
/** Minuti stimati per spostarsi (stima, usata solo quando non c'è un percorso reale). */
export function travelMinutes(a: LL, b: LL, mode: keyof typeof SPEED_KMH = "foot"): number {
  const km = roadDistance(a, b) / 1000;
  return Math.max(1, Math.round((km / SPEED_KMH[mode]) * 60));
}

export function formatDistance(m: number): string {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
}

export function formatDuration(min: number): string {
  if (min < 60) return `${Math.round(min)} min`;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function centroid(points: LL[]): LL {
  if (!points.length) return { lat: 0, lon: 0 };
  return {
    lat: points.reduce((s, p) => s + p.lat, 0) / points.length,
    lon: points.reduce((s, p) => s + p.lon, 0) / points.length,
  };
}
