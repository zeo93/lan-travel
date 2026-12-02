"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Map as MapIcon } from "lucide-react";
import { MapTab } from "@/components/trip/map-tab";
import { useTrips } from "@/components/providers";
import { Button, EmptyState, Skeleton, inputCls } from "@/components/ui";
import { loadPool, lsGet } from "@/lib/storage";
import type { TravelMode } from "@/lib/types";

export default function MapPage() {
  const { trips, ready } = useTrips();
  const [id, setId] = useState<string>("");
  const [mode, setMode] = useState<TravelMode>("foot");
  useEffect(() => { if (ready && !id && trips.length) { const a = lsGet<string>("tp:active", ""); setId(trips.find((t) => t.id === a)?.id ?? trips[0].id); } }, [ready, trips, id]);
  const trip = trips.find((t) => t.id === id);
  const pool = useMemo(() => (trip ? loadPool(trip.id) : []), [trip?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="px-5 pb-6 pt-6 md:pt-10">
      <h1 className="text-3xl font-extrabold tracking-tight">Mappa</h1>
      {!ready ? <Skeleton className="mt-5 h-[60dvh] w-full" /> : !trip ? (
        <div className="mt-5"><EmptyState icon={<MapIcon />} title="Nessun viaggio da mostrare" text="Crea un viaggio e aggiungi attività: appariranno qui con percorsi e distanze." action={<div className="flex gap-2"><Link href="/trips/new"><Button>Crea viaggio</Button></Link><Link href="/explore"><Button variant="secondary">Esplora</Button></Link></div>} /></div>
      ) : (
        <div className="mt-4 space-y-3">
          {trips.length > 1 && <select value={id} onChange={(e) => setId(e.target.value)} className={inputCls} aria-label="Viaggio">{trips.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}
          <MapTab trip={trip} pool={pool} mode={mode} setMode={setMode} height="h-[62dvh]" />
          <Link href={`/trips/${trip.id}?tab=itinerary`} className="block text-center text-sm font-semibold text-brand">Apri l&apos;itinerario di “{trip.name}” →</Link>
        </div>
      )}
    </div>
  );
}
