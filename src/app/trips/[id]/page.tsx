"use client";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CalendarDays, Pencil, Share2, Trash2, Users } from "lucide-react";
import { DiscoverTab } from "@/components/trip/discover-tab";
import { ItineraryTab } from "@/components/trip/itinerary-tab";
import { MapTab } from "@/components/trip/map-tab";
import { WeatherTab } from "@/components/trip/weather-tab";
import { ChatTab } from "@/components/trip/chat-tab";
import { ShareSheet } from "@/components/trip/share-sheet";
import { TripForm } from "@/components/trip-form";
import { useToast, useTrips } from "@/components/providers";
import { Button, EmptyState, Segmented, Sheet, Skeleton } from "@/components/ui";
import { usePlaces } from "@/hooks/use-places";
import { useWeather } from "@/hooks/use-weather";
import { daysBetween, formatRange } from "@/lib/dates";
import { lsSet } from "@/lib/storage";
import * as ops from "@/lib/tripOps";
import type { Place, TravelMode } from "@/lib/types";

type Tab = "discover" | "itinerary" | "map" | "weather" | "ai";
const TABS: { value: Tab; label: string }[] = [
  { value: "discover", label: "Scopri" }, { value: "itinerary", label: "Itinerario" }, { value: "map", label: "Mappa" }, { value: "weather", label: "Meteo" }, { value: "ai", label: "✨ AI" },
];

function TripPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const sp = useSearchParams();
  const toast = useToast();
  const { getTrip, ready, update: updateTrip, remove } = useTrips();
  const trip = getTrip(id);
  const [tab, setTabState] = useState<Tab>((sp.get("tab") as Tab) || "discover");
  const [mode, setMode] = useState<TravelMode>("foot");
  const [edit, setEdit] = useState(false);
  const [share, setShare] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [extra, setExtra] = useState<Place[]>([]);

  const setTab = useCallback((t: Tab) => { setTabState(t); history.replaceState(null, "", `?tab=${t}`); window.scrollTo({ top: 0 }); }, []);
  useEffect(() => { if (trip) lsSet("tp:active", trip.id); }, [trip?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const poolState = usePlaces({ key: id, cities: trip?.cities ?? [], types: trip?.types, enabled: Boolean(trip) });
  const weatherState = useWeather(trip?.cities[0], trip?.startDate ?? "", trip?.endDate ?? "");

  const pool = useMemo(() => {
    const m = new Map<string, Place>();
    for (const p of [...poolState.places, ...extra]) m.set(p.id, p);
    return [...m.values()];
  }, [poolState.places, extra]);
  const lookup = useCallback((pid: string) => trip?.places[pid] ?? pool.find((p) => p.id === pid), [trip?.places, pool]);
  const update = useCallback((fn: (t: NonNullable<typeof trip>) => NonNullable<typeof trip>) => updateTrip(id, fn), [updateTrip, id]);
  const askAi = useCallback((p: string) => { setPending(p); setTab("ai"); }, [setTab]);

  if (!ready) return <div className="space-y-4 p-5"><Skeleton className="h-10 w-2/3" /><Skeleton className="h-12 w-full" /><Skeleton className="h-64 w-full" /></div>;
  if (!trip) return <div className="p-5 pt-10"><EmptyState title="Viaggio non trovato" text="Potrebbe essere stato eliminato o appartenere a un altro account." action={<Link href="/trips"><Button>Vai ai miei viaggi</Button></Link>} /></div>;

  const common = { trip, update, lookup, pool, weather: weatherState.days };

  return (
    <div className="pb-6">
      <header className="no-print bg-gradient-to-br from-brand to-brand2 px-5 pb-5 pt-[calc(1rem+env(safe-area-inset-top))] text-brandfg md:rounded-b-[32px] md:pt-8">
        <div className="flex items-center justify-between">
          <button onClick={() => router.push("/trips")} aria-label="Indietro" className="-ml-2 grid h-10 w-10 place-items-center rounded-full hover:bg-white/15"><ArrowLeft size={22} /></button>
          <div className="flex gap-1">
            <button onClick={() => setShare(true)} aria-label="Condividi" className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/15"><Share2 size={20} /></button>
            <button onClick={() => setEdit(true)} aria-label="Modifica viaggio" className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/15"><Pencil size={20} /></button>
          </div>
        </div>
        <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-tight">{trip.name}</h1>
        <p className="mt-0.5 text-sm opacity-90">{trip.cities.map((c) => c.name).join(" · ")}</p>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm opacity-90">
          <span className="flex items-center gap-1.5"><CalendarDays size={15} />{formatRange(trip.startDate, trip.endDate)} ({daysBetween(trip.startDate, trip.endDate)} g)</span>
          <span className="flex items-center gap-1.5"><Users size={15} />{trip.travelers}</span>
          {trip.budget ? <span>💶 {trip.budget} €</span> : null}
        </div>
      </header>

      <div className="no-print sticky top-0 z-30 border-b border-line bg-bg/90 px-5 py-2.5 backdrop-blur pt-[calc(0.625rem+env(safe-area-inset-top))]">
        <Segmented<Tab> value={tab} onChange={setTab} options={TABS} />
      </div>

      <div className="px-5 pt-4">
        {tab === "discover" && <DiscoverTab {...common} poolState={poolState} onAskAi={askAi} />}
        {tab === "itinerary" && <ItineraryTab {...common} mode={mode} setMode={setMode} onShare={() => setShare(true)} onGoDiscover={() => setTab("discover")} onAskAi={askAi} />}
        {tab === "map" && <MapTab trip={trip} pool={pool} mode={mode} setMode={setMode} />}
        {tab === "weather" && <WeatherTab trip={trip} weather={weatherState.days} loading={weatherState.loading} error={weatherState.error} />}
        {tab === "ai" && <ChatTab {...common} pending={pending} clearPending={() => setPending(null)} addExtra={(ps) => setExtra((s) => [...s, ...ps])} />}
      </div>

      <ShareSheet trip={trip} open={share} onClose={() => setShare(false)} />
      <Sheet open={edit} onClose={() => setEdit(false)} title="Modifica viaggio" wide>
        <TripForm initial={trip} submitLabel="Salva modifiche" onSubmit={(v) => { update((t) => ops.editTripInfo(t, v)); setEdit(false); toast("Viaggio aggiornato", "ok"); }} />
        <Button variant="ghost" className="mt-3 w-full !text-danger" onClick={() => { if (confirm(`Eliminare “${trip.name}”?`)) { remove(trip.id); router.push("/trips"); toast("Viaggio eliminato", "info"); } }}><Trash2 size={18} />Elimina viaggio</Button>
      </Sheet>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="p-5"><Skeleton className="h-64 w-full" /></div>}><TripPage /></Suspense>;
}
