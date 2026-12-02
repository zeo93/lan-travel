import "server-only";

/** Client HTTP server-side con User-Agent identificabile (richiesto da OSM/Wikimedia), timeout e retry. */
const CONTACT = process.env.CONTACT_EMAIL ? ` (${process.env.CONTACT_EMAIL})` : "";
export const UA = `AITravelPlanner/0.1${CONTACT}`;

export class UpstreamError extends Error {
  constructor(message: string, public status = 502) { super(message); }
}

export async function fetchJson<T>(url: string, init: RequestInit & { timeoutMs?: number; retries?: number } = {}): Promise<T> {
  const { timeoutMs = 12000, retries = 2, ...rest } = init;
  let last: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, {
        ...rest,
        headers: { "User-Agent": UA, Accept: "application/json", ...(rest.headers ?? {}) },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new UpstreamError(`HTTP ${res.status} da ${new URL(url).host}`, res.status);
      const body = (await res.json()) as T & { error?: { code?: string; info?: string } };
      // MediaWiki risponde HTTP 200 con {error:{...}} quando è sovraccarico
      if (body && typeof body === "object" && "error" in body && body.error && typeof body.error === "object") {
        throw new UpstreamError(`${new URL(url).host}: ${body.error.code ?? "errore"}`, 503);
      }
      return body;
    } catch (e) {
      last = e;
      if (i < retries) await new Promise((r) => setTimeout(r, 600 * (i + 1) ** 2));
    }
  }
  throw last instanceof Error ? last : new UpstreamError("Servizio esterno non raggiungibile");
}

/** Cache in memoria con TTL e deduplica delle richieste in corso. */
export function memo<A extends unknown[], R>(ttlMs: number, keyFn: (...a: A) => string, fn: (...a: A) => Promise<R>, max = 200) {
  const store = new Map<string, { at: number; v: Promise<R> }>();
  return (...args: A): Promise<R> => {
    const k = keyFn(...args);
    const hit = store.get(k);
    if (hit && Date.now() - hit.at < ttlMs) return hit.v;
    const v = fn(...args);
    store.set(k, { at: Date.now(), v });
    v.catch(() => store.delete(k));
    if (store.size > max) store.delete(store.keys().next().value as string);
    return v;
  };
}
