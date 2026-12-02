import { handle, json } from "@/lib/server/api";
import { geocode } from "@/lib/server/geocode";
import { geocodeQuery } from "@/lib/schemas";

export const GET = handle(async (req: Request) => {
  const q = geocodeQuery.parse(Object.fromEntries(new URL(req.url).searchParams));
  return json({ results: await geocode(q.q, q.lang) }, 3600);
});
