"use client";
import { useMemo, useState } from "react";
import { Heart, RefreshCw, Search, Sparkles, Undo2 } from "lucide-react";
import { CATEGORY_META, CATEGORY_ORDER } from "@/lib/constants";
import { formatDistance, haversine } from "@/lib/geo";
import * as ops from "@/lib/tripOps";
import type { PlaceCategory } from "@/lib/types";
import { PlaceCard, PlaceCardSkeleton } from "../place-card";
import { useToast } from "../providers";
import { Button, Chip, EmptyState, ErrorBox, Notice, inputCls } from "../ui";
import type { TripTabProps } from "./types";
import type { usePlaces } from "@/hooks/use-places";

type Pool = ReturnType<typeof usePlaces>;
type Sort = "relevance" | "distance" | "duration";

export function DiscoverTab({ trip, update, pool, poolState, onAskAi }: TripTabProps & { poolState: Pool; onAskAi: (prompt: string) => void }) {
  const toast = useToast();
  const [cat, setCat] = useState<PlaceCategory | "all" | "fav">("all");
  const [q, setQ] = useState("");
  const [free, setFree] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [dur, setDur] = useState<"any" | "short" | "mid" | "long">("any");
  const [sort, setSort] = useState<Sort>("relevance");
  const [showExcluded, setShowExcluded] = useState(false);

  const all = useMemo(() => {
    const m = new Map(pool.map((p) => [p.id, p]));
    for (const id of trip.favorites) if (trip.places[id]) m.set(id, trip.places[id]);
    return [...m.values()];
  }, [pool, trip.favorites, trip.places]);

  const distCenter = (p: { lat: number; lon: number }) => Math.min(...trip.cities.map((c) => haversine(p, c)));

  const counts = useMemo(() => {
    const c: Partial<Record<PlaceCategory, number>> = {};
    for (const p of all) if (!trip.excluded.includes(p.id)) c[p.category] = (c[p.category] ?? 0) + 1;
    return c;
  }, [all, trip.excluded]);

  const list = useMemo(() => {
    let l = all.filter((p) => (showExcluded ? trip.excluded.includes(p.id) : !trip.excluded.includes(p.id)));
    if (cat === "fav") l = l.filter((p) => trip.favorites.includes(p.id));
    else if (cat !== "all") l = l.filter((p) => p.category === cat);
    if (q.trim()) { const n = q.trim().toLowerCase(); l = l.filter((p) => p.name.toLowerCase().includes(n) || p.cuisine?.toLowerCase().includes(n)); }
    if (free) l = l.filter((p) => p.cost === "free" || p.cost === "likely-free");
    if (hidden) l = l.filter((p) => p.hidden);
    if (dur === "short") l = l.filter((p) => p.durationMin <= 45);
    if (dur === "mid") l = l.filter((p) => p.durationMin > 45 && p.durationMin <= 120);
    if (dur === "long") l = l.filter((p) => p.durationMin > 120);
    if (sort === "distance") l = [...l].sort((a, b) => distCenter(a) - distCenter(b));
    else if (sort === "duration") l = [...l].sort((a, b) => a.durationMin - b.durationMin);
    else l = [...l].sort((a, b) => b.score - a.score);
    return l;
  }, [all, trip.excluded, trip.favorites, cat, q, free, hidden, dur, sort, showExcluded]); // eslint-disable-line react-hooks/exhaustive-deps

  const { loading, error, warnings, fromCache } = poolState;

  return (
    <div className="space-y-4">
      {fromCache && <Notice tone="info">Mostro i luoghi salvati sul dispositivo{loading ? " mentre aggiorno…" : "."}</Notice>}
      {warnings.map((w) => <Notice key={w}>{w}</Notice>)}
      {error && <ErrorBox message={error} onRetry={poolState.reload} />}

      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
        <input className={`${inputCls} pl-11`} placeholder="Cerca un luogo o una cucina…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca tra i luoghi" />
      </div>

      <div className="scroll-hide -mx-5 flex gap-2 overflow-x-auto px-5">
        <Chip active={cat === "all"} onClick={() => setCat("all")}>Tutti</Chip>
        <Chip active={cat === "fav"} onClick={() => setCat("fav")}><Heart size={14} />Preferiti{trip.favorites.length ? ` (${trip.favorites.length})` : ""}</Chip>
        {CATEGORY_ORDER.filter((c) => counts[c]).map((c) => (
          <Chip key={c} active={cat === c} onClick={() => setCat(c)}>{CATEGORY_META[c].emoji} {CATEGORY_META[c].plural} <span className="opacity-60">{counts[c]}</span></Chip>
        ))}
      </div>

      <div className="scroll-hide -mx-5 flex items-center gap-2 overflow-x-auto px-5">
        <Chip active={free} onClick={() => setFree(!free)}>💸 Gratuiti</Chip>
        <Chip active={hidden} onClick={() => setHidden(!hidden)}><Sparkles size={14} />Poco noti</Chip>
        {([["short", "≤ 45 min"], ["mid", "1–2 h"], ["long", "> 2 h"]] as const).map(([k, l]) => (
          <Chip key={k} active={dur === k} onClick={() => setDur(dur === k ? "any" : k)}>⏱ {l}</Chip>
        ))}
        <select aria-label="Ordina" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-9 shrink-0 rounded-full border border-line bg-surface px-3 text-sm font-medium">
          <option value="relevance">Più rilevanti</option><option value="distance">Più vicini al centro</option><option value="duration">Più brevi</option>
        </select>
      </div>

      {loading && !all.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <PlaceCardSkeleton key={i} />)}</div>
      ) : !list.length ? (
        <EmptyState icon={<Search />} title={showExcluded ? "Nessun luogo escluso" : "Nessun risultato"} text={error ? "Controlla la connessione e riprova." : "Prova a togliere qualche filtro, ad esempio “Gratuiti” o “Poco noti”."}
          action={<Button variant="secondary" onClick={() => { setQ(""); setFree(false); setHidden(false); setDur("any"); setCat("all"); }}>Azzera i filtri</Button>} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((p) => (
            <PlaceCard key={p.id} place={p} tripId={trip.id}
              inItinerary={trip.selected.includes(p.id)} favorite={trip.favorites.includes(p.id)}
              distanceLabel={trip.cities.length ? `${formatDistance(distCenter(p))} dal centro` : undefined}
              onAdd={() => { update((t) => ops.addPlace(t, p)); toast(`“${p.name}” aggiunto all'itinerario`, "ok"); }}
              onRemove={() => { update((t) => ops.removePlace(t, p.id)); toast("Rimosso dall'itinerario", "info"); }}
              onFavorite={() => update((t) => ops.toggleFavorite(t, p))}
              onExclude={showExcluded ? undefined : () => { update((t) => ops.excludePlace(t, p.id)); toast("Non te lo proporremo più", "info"); }} />
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        {poolState.canLoadMore && <Button variant="secondary" loading={loading} onClick={() => { void poolState.loadMore(); }}><RefreshCw size={16} />Cerca più lontano</Button>}
        <Button variant="secondary" onClick={() => onAskAi("Proponimi altre idee che non ho ancora visto, anche luoghi poco conosciuti, in linea con i miei interessi.")}><Sparkles size={16} />Altre proposte dall&apos;AI</Button>
        {trip.excluded.length > 0 && <Button variant="ghost" onClick={() => setShowExcluded(!showExcluded)}><Undo2 size={16} />{showExcluded ? "Torna ai luoghi" : `Esclusi (${trip.excluded.length})`}</Button>}
      </div>
      {showExcluded && list.length > 0 && (
        <div className="flex flex-wrap gap-2">{list.map((p) => <Chip key={p.id} onClick={() => update((t) => ops.restorePlace(t, p.id))}>↩ Ripristina {p.name}</Chip>)}</div>
      )}
      <p className="text-center text-xs text-muted">Dati: © OpenStreetMap contributors · Wikipedia. Le durate di visita sono stime per tipologia; orari e prezzi compaiono solo se presenti nelle fonti.</p>
    </div>
  );
}
