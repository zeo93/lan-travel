import "server-only";
import { fetchJson, memo } from "./http";

const api = (lang: string) => `https://${lang}.wikipedia.org/w/api.php`;
const qs = (o: Record<string, string | number>) => new URLSearchParams(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)]))).toString();

export interface GeoHit { pageid: number; title: string; lat: number; lon: number; dist: number; }

export const geosearch = memo(
  6 * 3600_000,
  (lang: string, lat: number, lon: number, radius: number, limit: number) => `${lang}|${lat.toFixed(3)}|${lon.toFixed(3)}|${radius}|${limit}`,
  async (lang: string, lat: number, lon: number, radius: number, limit = 80): Promise<GeoHit[]> => {
    const j = await fetchJson<{ query?: { geosearch?: GeoHit[] } }>(
      `${api(lang)}?${qs({ action: "query", list: "geosearch", gscoord: `${lat}|${lon}`, gsradius: Math.min(radius, 10000), gslimit: limit, format: "json" })}`,
    );
    return j.query?.geosearch ?? [];
  },
);

export interface WikiSummary {
  pageid: number;
  title: string;
  lang: string;
  extract?: string;
  thumbnail?: string;
  wikidata?: string;
}

interface RawPage {
  pageid: number; title: string; extract?: string;
  thumbnail?: { source: string };
  pageprops?: { wikibase_item?: string };
}

/** Riassunti (introduzione + miniatura + id Wikidata) per gruppi di pagine, 20 alla volta. */
export async function summaries(lang: string, by: { titles: string[] } | { pageids: number[] }): Promise<WikiSummary[]> {
  const list = "titles" in by ? by.titles : by.pageids;
  const chunks: (string | number)[][] = [];
  for (let i = 0; i < list.length; i += 20) chunks.push(list.slice(i, i + 20));
  const results = await Promise.all(
    chunks.map(async (ch) => {
      try {
        const j = await fetchJson<{ query?: { pages?: Record<string, RawPage> } }>(
          `${api(lang)}?${qs({
            action: "query", format: "json", redirects: 1,
            prop: "extracts|pageimages|pageprops", exintro: 1, explaintext: 1, exsentences: 4, exlimit: 20,
            piprop: "thumbnail", pithumbsize: 900, pilimit: 20, ppprop: "wikibase_item",
            ...("titles" in by ? { titles: ch.join("|") } : { pageids: ch.join("|") }),
          })}`,
        );
        return Object.values(j.query?.pages ?? {}).filter((p) => p.pageid).map<WikiSummary>((p) => ({
          pageid: p.pageid, title: p.title, lang, extract: p.extract?.trim() || undefined,
          thumbnail: p.thumbnail?.source, wikidata: p.pageprops?.wikibase_item,
        }));
      } catch { return []; }
    }),
  );
  return results.flat();
}

/** Da id Wikidata al titolo Wikipedia nella lingua preferita (fallback inglese). */
export async function sitelinks(ids: string[], lang: string): Promise<Record<string, { lang: string; title: string }>> {
  const out: Record<string, { lang: string; title: string }> = {};
  for (let i = 0; i < ids.length; i += 50) {
    const ch = ids.slice(i, i + 50);
    try {
      const j = await fetchJson<{ entities?: Record<string, { sitelinks?: Record<string, { title: string }> }> }>(
        `https://www.wikidata.org/w/api.php?${qs({ action: "wbgetentities", ids: ch.join("|"), props: "sitelinks", sitefilter: `${lang}wiki|enwiki`, format: "json" })}`,
      );
      for (const [id, e] of Object.entries(j.entities ?? {})) {
        const s = e.sitelinks?.[`${lang}wiki`] ?? e.sitelinks?.enwiki;
        if (s) out[id] = { lang: e.sitelinks?.[`${lang}wiki`] ? lang : "en", title: s.title };
      }
    } catch { /* arricchimento facoltativo */ }
  }
  return out;
}

/** Testo completo dell'articolo, diviso per sezioni. */
export const fullArticle = memo(
  24 * 3600_000,
  (lang: string, title: string) => `${lang}|${title}`,
  async (lang: string, title: string) => {
    const j = await fetchJson<{ query?: { pages?: Record<string, { pageid?: number; title: string; extract?: string; fullurl?: string }> } }>(
      `${api(lang)}?${qs({ action: "query", format: "json", redirects: 1, prop: "extracts|info", explaintext: 1, exsectionformat: "wiki", inprop: "url", titles: title })}`,
    );
    const p = Object.values(j.query?.pages ?? {})[0];
    if (!p?.pageid || !p.extract) return null;
    const sections: { heading: string; text: string }[] = [];
    let cur = { heading: "", text: "" };
    for (const line of p.extract.split("\n")) {
      const m = line.match(/^(={2,4})\s*(.+?)\s*\1\s*$/);
      if (m) { if (cur.text.trim()) sections.push({ ...cur, text: cur.text.trim() }); cur = { heading: m[2], text: "" }; }
      else cur.text += line + "\n";
    }
    if (cur.text.trim()) sections.push({ ...cur, text: cur.text.trim() });
    return { title: p.title, lang, url: p.fullurl ?? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(p.title)}`, sections };
  },
);

export interface CommonsImage { url: string; thumb: string; title: string; author?: string; license?: string; page: string; }

/** Fotografie reali da Wikimedia Commons scattate vicino alle coordinate. */
export const commonsNear = memo(
  24 * 3600_000,
  (lat: number, lon: number, radius: number) => `${lat.toFixed(4)}|${lon.toFixed(4)}|${radius}`,
  async (lat: number, lon: number, radius = 250): Promise<CommonsImage[]> => {
    const j = await fetchJson<{ query?: { pages?: Record<string, { title: string; imageinfo?: { url: string; thumburl?: string; mime?: string; extmetadata?: Record<string, { value: string }> }[] }> } }>(
      `https://commons.wikimedia.org/w/api.php?${qs({
        action: "query", format: "json", generator: "geosearch", ggscoord: `${lat}|${lon}`, ggsradius: radius,
        ggsnamespace: 6, ggslimit: 14, prop: "imageinfo", iiprop: "url|extmetadata|mime", iiurlwidth: 1000,
      })}`,
    );
    const strip = (s?: string) => s?.replace(/<[^>]+>/g, "").trim();
    return Object.values(j.query?.pages ?? {})
      .map((p) => ({ p, i: p.imageinfo?.[0] }))
      .filter((x) => x.i && /^image\/(jpeg|png)$/.test(x.i.mime ?? ""))
      .map<CommonsImage>(({ p, i }) => ({
        url: i!.url, thumb: i!.thumburl ?? i!.url, title: p.title.replace(/^File:/, ""),
        author: strip(i!.extmetadata?.Artist?.value), license: strip(i!.extmetadata?.LicenseShortName?.value),
        page: `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title)}`,
      }))
      .slice(0, 10);
  },
);
