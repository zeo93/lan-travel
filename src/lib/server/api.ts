import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { UpstreamError } from "./http";

/** Gestione centralizzata degli errori per tutte le API route. */
export function handle<A extends unknown[]>(fn: (...a: A) => Promise<Response>) {
  return async (...a: A): Promise<Response> => {
    try {
      return await fn(...a);
    } catch (e) {
      if (e instanceof ZodError) {
        return NextResponse.json({ error: e.issues.map((i) => i.message).join("; "), code: "bad_request" }, { status: 400 });
      }
      if (e instanceof UpstreamError) {
        return NextResponse.json({ error: e.message, code: "upstream" }, { status: e.status >= 500 ? 503 : 502 });
      }
      console.error("[api]", e);
      return NextResponse.json({ error: "Errore interno. Riprova tra poco.", code: "internal" }, { status: 500 });
    }
  };
}

const hits = new Map<string, number[]>();
/** Rate limit molto semplice in memoria (per istanza) per proteggere la chiave AI. */
export function rateLimit(req: Request, key: string, max = 20, windowMs = 60_000): boolean {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const k = `${key}:${ip}`;
  const now = Date.now();
  const arr = (hits.get(k) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= max) return false;
  arr.push(now);
  hits.set(k, arr);
  if (hits.size > 5000) hits.clear();
  return true;
}

export const json = <T,>(data: T, cacheSeconds = 0) =>
  NextResponse.json(data, cacheSeconds ? { headers: { "Cache-Control": `public, s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds * 4}` } } : undefined);
