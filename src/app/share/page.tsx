"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Copy, MapPin, Users } from "lucide-react";
import { MapView } from "@/components/map-dynamic";
import { useToast, useTrips } from "@/components/providers";
import { Button, Card, EmptyState, Notice, Skeleton } from "@/components/ui";
import { CATEGORY_META } from "@/lib/constants";
import { formatDate, formatRange } from "@/lib/dates";
import { formatDuration } from "@/lib/geo";
import { computeSchedule, fmtTime } from "@/lib/itinerary";
import { decodeTrip, type SharedTrip } from "@/lib/share";
import { uid } from "@/lib/tripOps";
import type { Trip } from "@/lib/types";

/** Visualizzazione in sola lettura di un itinerario condiviso tramite link. */
export default function SharePage() {
  const [trip, setTrip] = useState<SharedTrip | null | undefined>(undefined);
  const { add } = useTrips();
  const toast = useToast();
  const router = useRouter();

  useEffect(() => {
    const h = location.hash.slice(1);
    if (!h) return setTrip(null);
    decodeTrip(h).then((t) => setTrip(t?.days && t?.places ? t : null)).catch(() => setTrip(null));
  }, []);

  const markers = useMemo(() => (trip ? trip.days.flatMap((d, di) => d.items.map((id, i) => trip.places[id] && { id, lat: trip.places[id].lat, lon: trip.places[id].lon, name: trip.places[id].name, category: trip.places[id].category, n: i + 1, subtitle: `Giorno ${di + 1}` }).filter(Boolean) as never[]) : []), [trip]);

  if (trip === undefined) return <div className="space-y-3 p-5"><Skeleton className="h-10 w-2/3" /><Skeleton className="h-64 w-full" /></div>;
  if (!trip) return <div className="p-5 pt-16"><EmptyState title="Link non valido" text="Il link di condivisione è incompleto o danneggiato." action={<Link href="/"><Button>Vai alla home</Button></Link>} /></div>;

  const save = () => {
    const now = new Date().toISOString();
    const copy: Trip = { ...trip, id: uid(), name: `${trip.name} (condiviso)`, favorites: [], excluded: [], createdAt: now, updatedAt: now };
    add(copy);
    toast("Copia salvata nei tuoi viaggi", "ok");
    router.push(`/trips/${copy.id}?tab=itinerary`);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-5 pb-12 pt-6">
      <Notice tone="info">Stai visualizzando un itinerario condiviso (sola lettura).</Notice>
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">{trip.name}</h1>
        <p className="mt-1 text-muted">{trip.cities.map((c) => c.name).join(" · ")}</p>
        <p className="mt-2 flex flex-wrap gap-x-4 text-sm text-muted"><span className="flex items-center gap-1.5"><CalendarDays size={15} />{formatRange(trip.startDate, trip.endDate)}</span><span className="flex items-center gap-1.5"><Users size={15} />{trip.travelers}</span></p>
      </div>
      <Button onClick={save} className="w-full sm:w-auto"><Copy size={18} />Salva una copia nei miei viaggi</Button>
      {markers.length > 0 && <div className="h-72 overflow-hidden rounded-3xl border border-line"><MapView markers={markers} center={trip.cities[0]} /></div>}
      {trip.days.map((d, di) => {
        const sch = computeSchedule(d, trip.places);
        return (
          <section key={d.date}>
            <h2 className="mb-2 text-xl font-extrabold">Giorno {di + 1} <span className="text-sm font-normal capitalize text-muted">{formatDate(d.date, { weekday: "long", day: "numeric", month: "long" })}</span></h2>
            {!d.items.length ? <p className="text-sm text-muted">Giorno libero</p> : (
              <div className="space-y-2">
                {sch.items.map((s, i) => { const p = trip.places[s.id]; return p ? (
                  <Card key={s.id} className="flex items-center gap-3 p-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl font-bold text-white" style={{ background: CATEGORY_META[p.category].color }}>{i + 1}</span>
                    <div className="min-w-0 flex-1"><p className="font-bold leading-snug">{p.name}</p><p className="text-xs text-muted">{fmtTime(s.start)} · {CATEGORY_META[p.category].label} · ~{formatDuration(p.durationMin)}{p.address ? ` · ${p.address}` : ""}</p></div>
                    <a href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`} target="_blank" rel="noopener noreferrer" aria-label={`Indicazioni per ${p.name}`} className="grid h-9 w-9 place-items-center rounded-full bg-brandsoft text-brand"><MapPin size={16} /></a>
                  </Card>
                ) : null; })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
