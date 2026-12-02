import { handle, json } from "@/lib/server/api";
import { getWeather } from "@/lib/server/weather";
import { weatherQuery } from "@/lib/schemas";

export const GET = handle(async (req: Request) => {
  const q = weatherQuery.parse(Object.fromEntries(new URL(req.url).searchParams));
  return json({ days: await getWeather(q.lat, q.lon, q.start, q.end) }, 1800);
});
