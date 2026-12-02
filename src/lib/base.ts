/**
 * Prefisso di percorso quando l'app è servita in una sottocartella (es. "/travel").
 * Next.js lo applica da solo a <Link>, router e asset; va aggiunto a mano a fetch, SW e URL assoluti.
 */
export const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const withBase = (path: string) => (path.startsWith("/") ? `${BASE}${path}` : path);
