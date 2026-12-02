"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { List, LocateFixed, Map as MapIcon, Search } from "lucide-react";
import { CityPicker } from "@/components/city-picker";
import { MapView } from "@/components/map-dynamic";
import { PlaceCard, PlaceCardSkeleton } from "@/components/place-card";
import { useToast, useTrips } from "@/components/providers";
import { Button, Chip, EmptyState, ErrorBox, Notice, Segmented, Sheet } from "@/components/ui";
import { usePlaces } from "@/hooks/use-places";
import { CATEGORY_META, CATEGORY_ORDER } from "@/lib/constants";
import { formatDistance, haversine } from "@/lib/geo";
import { lsGet, lsSet } from "@/lib/storage";
import * as ops from "@/lib/tripOps";
import type { City, Place, PlaceCategory } from "@/lib/types";

export default function ExplorePage() {
  const router = useRouter();
  const toast = useToast();
  const { trips, update } = useTrips();
  const [city, setCity] = useState<City | null>(null);
  const [cats, setCats] = useState<PlaceCategory[]>([]);
  const [view, setView] = useState<"list" | "map">("list");
  const [free, setFree] = useState(false);
  const [geoBusy, setGeoBusy] = useState(false);
  const [pick, setPick] = useState<Place | null>(null);
  const [origin, setOrigin] = useState<{ lat: number; lon: number } | null>(null);

  useEffect(() => { const c = lsGet<City | null>("tp:explore:city", null); if (c) { setCity(c); setOrigin(c); } }, []);
  const set = (c: City | null) => { setCity(c); setOrigin(c); lsSet("tp:explore:city", c); };

  const state = usePlaces({ key: "explore", cities: city ? [city] : [], categories: cats.length ? cats : undefined, enabled: Boolean(city) });
  const list = useMemo(() => state.places.filter((p) => (!free || p.cost === "free" || p.cost === "likely-free") && (!cats.length || cats.includes(p.category))), [state.places, free, cats]);

  const locate = () => {
    if (!navigator.geolocation) return toast("Geolocalizzazione non supportata da questo dispositivo", "error");
    setGeoBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setGeoBusy(false); const c: City = { name: "La tua posizione", lat: pos.coords.latitude, lon: pos.coords.longitude }; set(c); },
      (err) => { setGeoBusy(false); toast(err.code === 1 ? "Permesso di posizione negato: attivalo nelle impostazioni del browser" : "Impossibile ottenere la posizione", "error"); },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <div className="px-5 pb-8 pt-6 md:pt-10">
      <h1 className="text-3xl font-extrabold tracking-tight">Esplora</h1>
      <p className="mb-5 mt-1 text-muted">Scopri cosa c&apos;è intorno a te o in qualsiasi città.</p>
      <div className="max-w-xl space-y-3">
        <CityPicker value={city && city.name !== "La tua posizione" ? [city] : []} onChange={(v) => set(v[v.length - 1] ?? null)} max={1} placeholder="Cerca una città…" />
        <Button variant="secondary" onClick={locate} loading={geoBusy} className="w-full sm:w-auto"><LocateFixed size={18} />Vicino a me</Button>
      </div>

      {city && (
        <div className="mt-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="font-semibold">📍 {city.name}</p>
            <Segmented<"list" | "map"> className="w-48" value={view} onChange={setView} options={[{ value: "list", label: <span className="flex items-center justify-center gap-1"><List size={14} />Lista</span> }, { value: "map", label: <span className="flex items-center justify-center gap-1"><MapIcon size={14} />Mappa</span> }]} />
          </div>
          <div className="scroll-hide -mx-5 flex gap-2 overflow-x-auto px-5">
            <Chip active={free} onClick={() => setFree(!free)}>💸 Gratuiti</Chip>
            {CATEGORY_ORDER.map((c) => <Chip key={c} active={cats.includes(c)} onClick={() => setCats((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]))}>{CATEGORY_META[c].emoji} {CATEGORY_META[c].plural}</Chip>)}
          </div>
          {state.fromCache && <Notice tone="info">Mostro i risultati salvati{state.loading ? " mentre aggiorno…" : "."}</Notice>}
          {state.warnings.map((w) => <Notice key={w}>{w}</Notice>)}
          {state.error && <ErrorBox message={state.error} onRetry={state.reload} />}

          {view === "map" ? (
            <div className="h-[60dvh] overflow-hidden rounded-3xl border border-line">
              <MapView markers={list.slice(0, 120).map((p) => ({ id: p.id, lat: p.lat, lon: p.lon, name: p.name, category: p.category, href: `/place/${p.id}` }))} center={city} user={city.name === "La tua posizione" ? city : null} onOpen={(h) => router.push(h)} />
            </div>
          ) : state.loading && !list.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <PlaceCardSkeleton key={i} />)}</div>
          ) : !list.length ? (
            <EmptyState icon={<Search />} title="Nessun luogo trovato" text="Prova ad ampliare il raggio o a togliere i filtri." action={<Button variant="secondary" onClick={() => void state.loadMore()}>Cerca più lontano</Button>} />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((p) => (
                <PlaceCard key={p.id} place={p} distanceLabel={origin ? `a ${formatDistance(haversine(origin, p))}` : undefined} onAdd={() => setPick(p)} />
              ))}
            </div>
          )}
          {state.canLoadMore && list.length > 0 && view === "list" && <div className="text-center"><Button variant="secondary" loading={state.loading} onClick={() => void state.loadMore()}>Cerca più lontano</Button></div>}
        </div>
      )}

      <Sheet open={!!pick} onClose={() => setPick(null)} title="Aggiungi a un viaggio">
        {trips.length === 0 ? <EmptyState title="Non hai ancora viaggi" text="Crea un viaggio per salvare i luoghi." action={<Button onClick={() => router.push("/trips/new")}>Crea viaggio</Button>} /> : (
          <div className="space-y-2">
            {trips.map((t) => (
              <button key={t.id} onClick={() => { if (pick) { update(t.id, (x) => ops.addPlace(x, pick)); toast(`Aggiunto a “${t.name}”`, "ok"); } setPick(null); }} className="flex w-full items-center justify-between rounded-2xl border border-line p-3 text-left hover:bg-surface2">
                <span><b>{t.name}</b><span className="block text-xs text-muted">{t.cities.map((c) => c.name).join(", ")}</span></span>
              </button>
            ))}
          </div>
        )}
      </Sheet>
    </div>
  );
}
