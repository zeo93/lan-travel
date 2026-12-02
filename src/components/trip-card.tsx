"use client";
import Link from "next/link";
import { useState } from "react";
import { CalendarDays, Copy, MoreVertical, Trash2, Users } from "lucide-react";
import { daysBetween, daysUntil, formatRange, tripStatus } from "@/lib/dates";
import type { Trip } from "@/lib/types";
import { Badge, Button, Sheet } from "./ui";
import { PlaceImage } from "./place-card";

export function TripCard({ trip, onDuplicate, onDelete }: { trip: Trip; onDuplicate?: () => void; onDelete?: () => void }) {
  const [menu, setMenu] = useState(false);
  const status = tripStatus(trip.startDate, trip.endDate);
  const cover = trip.selected.map((i) => trip.places[i]).find((p) => p?.image) ?? Object.values(trip.places).find((p) => p.image);
  const d = daysUntil(trip.startDate);
  return (
    <article className="anim-rise relative overflow-hidden rounded-3xl border border-line bg-surface shadow-card">
      <Link href={`/trips/${trip.id}`} className="block">
        <div className="relative h-36 overflow-hidden bg-gradient-to-br from-brand to-brand2">
          {cover && <PlaceImage place={cover} />}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
          <div className="absolute bottom-3 left-4 right-14 text-white">
            <h3 className="line-clamp-1 text-xl font-extrabold drop-shadow">{trip.name}</h3>
            <p className="line-clamp-1 text-sm text-white/85">{trip.cities.map((c) => c.name).join(" · ")}</p>
          </div>
          <div className="absolute left-3 top-3">
            {status === "ongoing" ? <Badge tone="ok">In corso</Badge> : status === "upcoming" ? <Badge tone="brand">{d === 0 ? "Oggi" : d === 1 ? "Domani" : `Tra ${d} giorni`}</Badge> : <Badge>Concluso</Badge>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4 text-sm text-muted">
          <span className="flex items-center gap-1.5"><CalendarDays size={15} />{formatRange(trip.startDate, trip.endDate)}</span>
          <span className="flex items-center gap-1.5"><Users size={15} />{trip.travelers}</span>
          <span>{daysBetween(trip.startDate, trip.endDate)} giorni · {trip.selected.length} attività</span>
        </div>
      </Link>
      {(onDuplicate || onDelete) && (
        <button onClick={() => setMenu(true)} aria-label="Azioni viaggio" className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-black/45 text-white backdrop-blur"><MoreVertical size={18} /></button>
      )}
      <Sheet open={menu} onClose={() => setMenu(false)} title={trip.name}>
        <div className="flex flex-col gap-2 pb-2">
          {onDuplicate && <Button variant="secondary" onClick={() => { onDuplicate(); setMenu(false); }}><Copy size={18} />Duplica viaggio</Button>}
          {onDelete && <Button variant="danger" onClick={() => { if (confirm(`Eliminare definitivamente “${trip.name}”?`)) { onDelete(); setMenu(false); } }}><Trash2 size={18} />Elimina</Button>}
        </div>
      </Sheet>
    </article>
  );
}
