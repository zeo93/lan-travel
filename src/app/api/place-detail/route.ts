import { handle, json } from "@/lib/server/api";
import { commonsNear, fullArticle } from "@/lib/server/wikipedia";
import { detailQuery } from "@/lib/schemas";

/** Scheda di approfondimento: articolo Wikipedia diviso per sezioni + foto Wikimedia Commons vicine. */
export const GET = handle(async (req: Request) => {
  const q = detailQuery.parse(Object.fromEntries(new URL(req.url).searchParams));
  const [article, images] = await Promise.all([
    q.wikiLang && q.wikiTitle ? fullArticle(q.wikiLang, q.wikiTitle).catch(() => null) : Promise.resolve(null),
    commonsNear(q.lat, q.lon, 200).catch(() => []),
  ]);
  return json({ article, images }, 3600);
});
