"use client";
import Link from "next/link";
import { useState } from "react";
import { Luggage, Plus } from "lucide-react";
import { TripCard } from "@/components/trip-card";
import { useToast, useTrips } from "@/components/providers";
import { Button, EmptyState, Segmented, Skeleton } from "@/components/ui";
import { tripStatus } from "@/lib/dates";

export default function TripsPage() {
  const { trips, ready, remove, duplicate } = useTrips();
  const toast = useToast();
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const list = trips
    .filter((t) => (tripStatus(t.startDate, t.endDate) === "past") === (tab === "past"))
    .sort((a, b) => (tab === "past" ? b.startDate.localeCompare(a.startDate) : a.startDate.localeCompare(b.startDate)));

  return (
    <div className="px-5 pb-8 pt-6 md:pt-10">
      <div className="flex items-end justify-between gap-3">
        <div><h1 className="text-3xl font-extrabold tracking-tight">I miei viaggi</h1><p className="mt-1 text-muted">{trips.length ? `${trips.length} viaggi salvati` : "Nessun viaggio ancora"}</p></div>
        <Link href="/trips/new"><Button><Plus size={18} />Nuovo</Button></Link>
      </div>
      <Segmented className="my-5 max-w-sm" value={tab} onChange={setTab} options={[{ value: "upcoming", label: "In programma" }, { value: "past", label: "Passati" }]} />
      {!ready ? (
        <div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-56" /><Skeleton className="h-56" /></div>
      ) : list.length === 0 ? (
        <EmptyState icon={<Luggage />} title={tab === "past" ? "Nessun viaggio passato" : "Non hai viaggi in programma"}
          text={tab === "past" ? "I viaggi conclusi appariranno qui." : "Crea il tuo primo viaggio: scegli destinazione e date e ti proponiamo luoghi reali da visitare."}
          action={tab === "upcoming" ? <Link href="/trips/new"><Button><Plus size={18} />Pianifica un viaggio</Button></Link> : undefined} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((t) => (
            <TripCard key={t.id} trip={t} onDelete={() => { remove(t.id); toast("Viaggio eliminato", "info"); }}
              onDuplicate={() => { const c = duplicate(t.id); if (c) toast("Viaggio duplicato", "ok"); }} />
          ))}
        </div>
      )}
    </div>
  );
}
