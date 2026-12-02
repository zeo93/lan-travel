import { handle, json } from "@/lib/server/api";
import { searchPlaces } from "@/lib/server/places";
import { categoriesForTypes } from "@/lib/constants";
import { placesQuery } from "@/lib/schemas";

export const maxDuration = 60;

export const GET = handle(async (req: Request) => {
  const q = placesQuery.parse(Object.fromEntries(new URL(req.url).searchParams));
  const categories = q.cats ?? categoriesForTypes(q.types);
  const r = await searchPlaces({ lat: q.lat, lon: q.lon, radius: q.radius, categories, types: q.types, lang: q.lang });
  // risposte parziali (fonte principale giù) non vanno cacheate dalla CDN
  return json(r, r.sources.osm ? 600 : 0);
});
