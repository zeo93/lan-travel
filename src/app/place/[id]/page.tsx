"use client";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, BookOpen, Check, Clock, ExternalLink, Globe, Heart, Lightbulb, MapPin, Navigation, Phone, Plus, Sparkles, Wallet, Accessibility, CalendarClock, Utensils } from "lucide-react";
import { MapView } from "@/components/map-dynamic";
import { PlaceCard, PlaceImage } from "@/components/place-card";
import { useServices, useToast, useTrips } from "@/components/providers";
import { Badge, Button, Card, EmptyState, ErrorBox, Notice, Skeleton, Spinner } from "@/components/ui";
import { api, ApiError, qs } from "@/lib/api";
import { CATEGORY_META } from "@/lib/constants";
import { findPlace } from "@/lib/findPlace";
import { formatDistance, formatDuration, haversine } from "@/lib/geo";
import { costLabel, hoursLabel, mapsLink, osmLink, wikiLink } from "@/lib/placeUi";
import { loadPool } from "@/lib/storage";
import * as ops from "@/lib/tripOps";
import { describeHours } from "@/lib/openingHours";
import type { Place } from "@/lib/types";

interface Detail {
  article: { title: string; lang: string; url: string; sections: { heading: string; text: string }[] } | null;
  images: { url: string; thumb: string; title: string; author?: string; license?: string; page: string }[];
}
interface Guide { intro: string; curiosities: string[]; tips: string[]; bestTime: string; }

const HISTORY = /stori|origin|histor|fondaz|cenni/i;
const CURIO = /curiosit|trivia|aneddot|leggend|in the arts|nella cultura|cultura di massa|popular culture/i;
const SKIP = /note|bibliograf|collegament|voci correlate|altri progetti|riferimenti|references|see also|external|further|sources|galleria|gallery/i;

function Content() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const { ai } = useServices();
  const { getTrip, update, ready } = useTrips();
  const tripId = sp.get("trip") ?? undefined;
  const trip = tripId ? getTrip(tripId) : undefined;
  const [place, setPlace] = useState<Place | undefined>();
  const [looked, setLooked] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guide, setGuide] = useState<Guide | null>(null);
  const [guideLoading, setGuideLoading] = useState(false);
  const [photo, setPhoto] = useState(0);

  useEffect(() => { if (ready) { setPlace(findPlace(id, trip)); setLooked(true); } }, [id, ready, trip?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!place) return;
    let dead = false;
    setLoading(true); setError(null);
    api<Detail>(`/api/place-detail?${qs({ lat: place.lat, lon: place.lon, wikiLang: place.wikipedia?.lang, wikiTitle: place.wikipedia?.title })}`)
      .then((d) => !dead && setDetail(d)).catch((e) => !dead && setError(e instanceof ApiError ? e.message : "Dettagli non disponibili"))
      .finally(() => !dead && setLoading(false));
    return () => { dead = true; };
  }, [place?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const nearby = useMemo(() => {
    if (!place) return [];
    const pools = [...(trip ? Object.values(trip.places) : []), ...(tripId ? loadPool(tripId) : []), ...loadPool("explore")];
    const m = new Map(pools.map((p) => [p.id, p]));
    return [...m.values()].filter((p) => p.id !== place.id).map((p) => ({ p, d: haversine(place, p) })).sort((a, b) => a.d - b.d).slice(0, 6);
  }, [place, trip, tripId]);

  if (!looked) return <div className="space-y-4 p-5"><Skeleton className="h-64 w-full" /><Skeleton className="h-8 w-2/3" /></div>;
  if (!place) return <div className="p-5 pt-10"><EmptyState title="Luogo non trovato" text="Apri i luoghi dalla lista di un viaggio o da Esplora: i dati vengono salvati sul dispositivo." action={<Button onClick={() => router.back()}>Indietro</Button>} /></div>;

  const m = CATEGORY_META[place.category];
  const cost = costLabel(place);
  const hrs = hoursLabel(place);
  const sections = (detail?.article?.sections ?? []).filter((s) => s.heading && !SKIP.test(s.heading) && s.text.length > 80);
  const history = sections.filter((s) => HISTORY.test(s.heading));
  const curios = sections.filter((s) => CURIO.test(s.heading));
  const other = sections.filter((s) => !HISTORY.test(s.heading) && !CURIO.test(s.heading)).slice(0, 3);
  const intro = detail?.article?.sections.find((s) => !s.heading)?.text ?? place.description;
  const photos = [place.image && { url: place.image, thumb: place.image, title: place.name, page: wikiLink(place) ?? "", author: undefined, license: undefined }, ...(detail?.images ?? [])].filter(Boolean) as (Detail["images"][number])[];
  const inTrip = trip?.selected.includes(place.id);
  const fav = trip?.favorites.includes(place.id);
  const month = trip ? new Date(trip.startDate).getMonth() + 1 : undefined;

  async function makeGuide() {
    setGuideLoading(true);
    try {
      const source = [intro, ...history.map((s) => s.text), ...other.map((s) => s.text)].filter(Boolean).join("\n\n").slice(0, 5500) || (place!.description ?? "");
      const g = await api<Guide>("/api/guide", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: place!.name, category: m.label, city: trip?.cities[0]?.name, month, source: source || place!.name }) });
      setGuide(g);
    } catch (e) { toast(e instanceof ApiError ? e.message : "Guida non disponibile", "error"); } finally { setGuideLoading(false); }
  }

  return (
    <div className="pb-8">
      <div className="relative h-72 overflow-hidden bg-surface2 md:mx-5 md:mt-5 md:rounded-[32px]">
        {photos[photo] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photos[photo].thumb} alt={photos[photo].title} className="h-full w-full object-cover" referrerPolicy="no-referrer" />
        ) : <PlaceImage place={place} eager />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/30" />
        <button onClick={() => router.back()} aria-label="Indietro" className="absolute left-4 top-[calc(1rem+env(safe-area-inset-top))] grid h-10 w-10 place-items-center rounded-full bg-white/90 text-black shadow"><ArrowLeft size={20} /></button>
        {trip && <button onClick={() => update(trip.id, (t) => ops.toggleFavorite(t, place))} aria-pressed={fav} aria-label="Preferito" className="absolute right-4 top-[calc(1rem+env(safe-area-inset-top))] grid h-10 w-10 place-items-center rounded-full bg-white/90 text-black shadow"><Heart size={20} className={fav ? "fill-accent text-accent" : ""} /></button>}
        {photos.length > 1 && <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">{photos.map((_, i) => <button key={i} aria-label={`Foto ${i + 1}`} onClick={() => setPhoto(i)} className={`h-2 rounded-full transition-all ${i === photo ? "w-6 bg-white" : "w-2 bg-white/60"}`} />)}</div>}
      </div>
      {photos[photo]?.author && <p className="px-5 pt-1 text-[11px] text-muted md:px-10">Foto: {photos[photo].author} · {photos[photo].license} · <a href={photos[photo].page} target="_blank" rel="noopener noreferrer" className="underline">Wikimedia Commons</a></p>}

      <div className="space-y-6 px-5 pt-4 md:px-10">
        <section>
          <div className="flex flex-wrap gap-1.5"><Badge tone="brand">{m.emoji} {m.label}</Badge>{place.hidden && <Badge tone="warn"><Sparkles size={12} />Luogo poco noto</Badge>}</div>
          <h1 className="mt-2 text-3xl font-extrabold leading-tight tracking-tight">{place.name}</h1>
          {place.address && <p className="mt-1 flex items-start gap-1.5 text-muted"><MapPin size={16} className="mt-0.5 shrink-0" />{place.address}</p>}
          {trip && (
            <div className="mt-4">
              {inTrip ? <Button variant="secondary" className="w-full sm:w-auto" onClick={() => { update(trip.id, (t) => ops.removePlace(t, place.id)); toast("Rimosso dall'itinerario", "info"); }}><Check size={18} />In itinerario · Rimuovi</Button>
                : <Button className="w-full sm:w-auto" onClick={() => { update(trip.id, (t) => ops.addPlace(t, place)); toast("Aggiunto all'itinerario", "ok"); }}><Plus size={18} />Aggiungi a “{trip.name}”</Button>}
            </div>
          )}
        </section>

        {place.closedNote && <Notice>⚠ {place.closedNote}. Verifica sempre sul sito ufficiale prima di andare.</Notice>}

        <section className="grid gap-3 sm:grid-cols-2">
          <Card className="space-y-3 p-4">
            <h2 className="font-bold">Informazioni pratiche</h2>
            <Info icon={<Clock size={18} />} label="Orari di apertura" value={place.openingHours ? describeHours(place.openingHours)! : "Non disponibili nelle fonti: verifica sul sito ufficiale"} tone={hrs.tone} />
            <Info icon={<Wallet size={18} />} label="Prezzo" value={cost.text + (place.cost === "likely-free" ? " (dedotto dalla tipologia)" : "")} />
            <Info icon={<CalendarClock size={18} />} label="Tempo consigliato" value={`~${formatDuration(place.durationMin)} (stima per tipologia)`} />
            {place.cuisine && <Info icon={<Utensils size={18} />} label="Cucina" value={place.cuisine} />}
            {place.wheelchair && <Info icon={<Accessibility size={18} />} label="Accessibilità sedia a rotelle" value={{ yes: "Sì", limited: "Limitata", no: "No" }[place.wheelchair] ?? place.wheelchair} />}
            {place.phone && <Info icon={<Phone size={18} />} label="Telefono" value={<a href={`tel:${place.phone.replace(/\s/g, "")}`} className="text-brand underline">{place.phone}</a>} />}
            {place.website && <Info icon={<Globe size={18} />} label="Sito web" value={<a href={place.website} target="_blank" rel="noopener noreferrer" className="break-all text-brand underline">{place.website.replace(/^https?:\/\/(www\.)?/, "")}</a>} />}
          </Card>
          <Card className="overflow-hidden p-0">
            <div className="h-48 sm:h-full sm:min-h-56"><MapView markers={[{ id: place.id, lat: place.lat, lon: place.lon, name: place.name, category: place.category }]} center={place} /></div>
          </Card>
        </section>

        <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {([["walking", "A piedi"], ["driving", "In auto"], ["transit", "Mezzi pubblici"], ["bicycling", "In bici"]] as const).map(([mode, label]) => (
            <a key={mode} href={mapsLink(place, mode)} target="_blank" rel="noopener noreferrer" className="flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-line bg-surface text-sm font-semibold active:scale-95"><Navigation size={15} />{label}</a>
          ))}
        </section>

        <section className="space-y-4">
          <h2 className="flex items-center gap-2 text-xl font-bold"><BookOpen size={20} className="text-brand" />Descrizione e storia</h2>
          {loading && !intro ? <div className="space-y-2"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-4/5" /></div>
            : intro ? <p className="whitespace-pre-line leading-relaxed">{intro}</p>
            : <Notice tone="info">Per questo luogo non esiste una scheda enciclopedica nelle fonti aperte (è tipico dei luoghi poco noti). Puoi consultare il sito ufficiale o la posizione su OpenStreetMap.</Notice>}
          {history.map((s) => <div key={s.heading}><h3 className="font-bold">{s.heading}</h3><p className="mt-1 whitespace-pre-line leading-relaxed text-[15px]">{s.text.slice(0, 1800)}{s.text.length > 1800 ? "…" : ""}</p></div>)}
          {other.map((s) => <div key={s.heading}><h3 className="font-bold">{s.heading}</h3><p className="mt-1 whitespace-pre-line leading-relaxed text-[15px]">{s.text.slice(0, 900)}{s.text.length > 900 ? "…" : ""}</p></div>)}
          {curios.length > 0 && <Card className="p-4"><h3 className="flex items-center gap-2 font-bold"><Lightbulb size={18} className="text-accent" />Curiosità</h3>{curios.map((s) => <p key={s.heading} className="mt-2 whitespace-pre-line text-[15px] leading-relaxed">{s.text.slice(0, 1200)}</p>)}</Card>}
          {error && <ErrorBox message={error} />}
          {detail?.article && <p className="text-xs text-muted">Testo da <a href={detail.article.url} target="_blank" rel="noopener noreferrer" className="underline">Wikipedia ({detail.article.lang})</a>, licenza CC BY-SA 4.0.{place.descriptionLang && place.descriptionLang !== "it" ? " Testo originale in lingua " + place.descriptionLang + "." : ""}</p>}
          <div className="flex flex-wrap gap-3 text-sm font-semibold text-brand">
            <a href={osmLink(place)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1"><ExternalLink size={14} />OpenStreetMap</a>
          </div>
        </section>

        <section>
          <Card className="space-y-3 p-4">
            <h2 className="flex items-center gap-2 font-bold"><Sparkles size={18} className="text-brand" />Guida dell&apos;assistente AI</h2>
            {guide ? (
              <div className="space-y-3 text-[15px]">
                <p>{guide.intro}</p>
                {guide.curiosities.length > 0 && <div><h3 className="font-bold">Curiosità</h3><ul className="list-disc space-y-1 pl-5">{guide.curiosities.map((c) => <li key={c}>{c}</li>)}</ul></div>}
                {guide.tips.length > 0 && <div><h3 className="font-bold">Consigli per la visita</h3><ul className="list-disc space-y-1 pl-5">{guide.tips.map((c) => <li key={c}>{c}</li>)}</ul></div>}
                {guide.bestTime && <div><h3 className="font-bold">Periodo migliore</h3><p>{guide.bestTime}</p></div>}
                <p className="text-xs text-muted">Testo generato dall&apos;AI a partire dalla voce Wikipedia. Consigli pratici indicativi: verifica orari e prezzi sulle fonti ufficiali.</p>
              </div>
            ) : (
              <>
                <p className="text-sm text-muted">Curiosità, consigli di visita e periodo migliore, generati a partire dal testo della fonte (nessun dato inventato su orari o prezzi).</p>
                <Button variant="secondary" loading={guideLoading} disabled={!ai || loading} onClick={makeGuide}>{guideLoading ? <Spinner className="h-4 w-4" /> : <Sparkles size={16} />}Genera la guida</Button>
                {!ai && <p className="text-xs text-warn">Richiede ANTHROPIC_API_KEY sul server.</p>}
              </>
            )}
          </Card>
        </section>

        {nearby.length > 0 && (
          <section>
            <h2 className="mb-3 text-xl font-bold">Nelle vicinanze</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {nearby.map(({ p, d }) => <PlaceCard key={p.id} place={p} tripId={tripId} compact distanceLabel={`a ${formatDistance(d * 1.3)} a piedi`} />)}
            </div>
          </section>
        )}
        <Link href={tripId ? `/trips/${tripId}` : "/explore"} className="block text-center text-sm font-semibold text-brand">← Torna {tripId ? "al viaggio" : "a Esplora"}</Link>
      </div>
    </div>
  );
}

function Info({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 text-muted">{icon}</span>
      <div className="min-w-0"><p className="text-xs font-semibold text-muted">{label}</p><p className={`text-[15px] ${tone === "warn" ? "text-warn" : ""}`}>{value}</p></div>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="p-5"><Skeleton className="h-64 w-full" /></div>}><Content /></Suspense>;
}
