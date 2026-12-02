"use client";
import Link from "next/link";
import { Check, Clock, EyeOff, Heart, Plus, Sparkles, Star, Wallet, X } from "lucide-react";
import clsx from "clsx";
import { CATEGORY_META } from "@/lib/constants";
import { formatDuration } from "@/lib/geo";
import { costLabel } from "@/lib/placeUi";
import type { Place } from "@/lib/types";
import { Badge } from "./ui";

export function PlaceImage({ place, className, eager }: { place: Place; className?: string; eager?: boolean }) {
  const m = CATEGORY_META[place.category];
  if (place.image) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={place.image} alt={place.name} loading={eager ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer" className={clsx("h-full w-full object-cover", className)} />;
  }
  return (
    <div className={clsx("grid h-full w-full place-items-center text-5xl", className)} style={{ background: `linear-gradient(135deg, ${m.color}33, ${m.color}88)` }} aria-hidden>
      {m.emoji}
    </div>
  );
}

interface Props {
  place: Place;
  tripId?: string;
  inItinerary?: boolean;
  favorite?: boolean;
  distanceLabel?: string;
  onAdd?: () => void;
  onRemove?: () => void;
  onFavorite?: () => void;
  onExclude?: () => void;
  compact?: boolean;
}

export function PlaceCard({ place, tripId, inItinerary, favorite, distanceLabel, onAdd, onRemove, onFavorite, onExclude, compact }: Props) {
  const m = CATEGORY_META[place.category];
  const cost = costLabel(place);
  const href = `/place/${place.id}${tripId ? `?trip=${tripId}` : ""}`;
  return (
    <article className="anim-rise group relative overflow-hidden rounded-3xl border border-line bg-surface shadow-card">
      <Link href={href} className="relative block aspect-[16/10] overflow-hidden bg-surface2" aria-label={`Dettagli: ${place.name}`}>
        <PlaceImage place={place} className="transition duration-500 group-hover:scale-105" />
        <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur">{m.emoji} {m.label}</span>
        {place.hidden && <span className="absolute bottom-3 left-3 flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs font-bold text-white"><Sparkles size={12} />Poco noto</span>}
      </Link>
      {onFavorite && (
        <button onClick={onFavorite} aria-pressed={favorite} aria-label={favorite ? "Rimuovi dai preferiti" : "Aggiungi ai preferiti"}
          className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-white/90 text-fg shadow transition active:scale-90"
          >
          <Heart size={20} className={clsx(favorite && "fill-accent text-accent")} />
        </button>
      )}
      <div className="p-4">
        <Link href={href}><h3 className="line-clamp-2 text-[17px] font-bold leading-snug">{place.name}</h3></Link>
        {place.cuisine && <p className="mt-0.5 text-sm text-muted">Cucina: {place.cuisine}</p>}
        {!compact && place.description && <p className="mt-1.5 line-clamp-2 text-sm text-muted">{place.description}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Badge><Clock size={12} />~{formatDuration(place.durationMin)}</Badge>
          <Badge tone={cost.tone === "neutral" ? "neutral" : cost.tone}><Wallet size={12} />{cost.text}</Badge>
          {distanceLabel && <Badge>{distanceLabel}</Badge>}
          {place.closedNote && <Badge tone="warn">⚠ {place.closedNote}</Badge>}
        </div>
        {(onAdd || onRemove) && (
          <div className="mt-4 flex items-center gap-2">
            {inItinerary ? (
              <button onClick={onRemove} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-brandsoft font-semibold text-brand transition active:scale-[.97]">
                <Check size={18} /> In itinerario · Rimuovi
              </button>
            ) : (
              <button onClick={onAdd} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-brand font-semibold text-brandfg transition active:scale-[.97]">
                <Plus size={18} /> Aggiungi all&apos;itinerario
              </button>
            )}
            {onExclude && (
              <button onClick={onExclude} aria-label="Non mi interessa" title="Non mi interessa" className="grid h-11 w-11 place-items-center rounded-2xl border border-line text-muted transition hover:text-danger active:scale-90">
                <EyeOff size={18} />
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

export function PlaceCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-surface">
      <div className="skeleton aspect-[16/10] !rounded-none" />
      <div className="space-y-3 p-4"><div className="skeleton h-5 w-3/4" /><div className="skeleton h-4 w-full" /><div className="skeleton h-11 w-full" /></div>
    </div>
  );
}

export { Star, X };
