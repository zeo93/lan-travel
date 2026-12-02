import { withBase } from "./base";

/** Client per le API interne con gestione uniforme degli errori di rete. */
export class ApiError extends Error {
  constructor(message: string, public code: string = "network", public status = 0) { super(message); }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(withBase(path), init);
  } catch {
    throw new ApiError(typeof navigator !== "undefined" && !navigator.onLine ? "Sei offline. Mostro i dati salvati." : "Connessione non riuscita. Controlla la rete e riprova.", "network");
  }
  if (!res.ok) {
    let body: { error?: string; code?: string } = {};
    try { body = await res.json(); } catch { /* corpo non JSON */ }
    throw new ApiError(body.error ?? `Errore ${res.status}`, body.code ?? "http", res.status);
  }
  return res.json() as Promise<T>;
}

export const qs = (o: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString();
