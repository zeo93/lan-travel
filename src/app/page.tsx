"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Compass, Lightbulb, MapPin, Plus, Sparkles } from "lucide-react";
import { Button, Card, Skeleton } from "@/components/ui";
import { TripCard } from "@/components/trip-card";
import { useAuth, useTrips } from "@/components/providers";
import { seasonOf, todayISO, tripStatus } from "@/lib/dates";
import { SEASON_TIPS } from "@/lib/weather";

const DESTINATIONS = [
  { city: "Roma", emoji: "🏛️", tag: "Storia e dolce vita" }, { city: "Firenze", emoji: "🎨", tag: "Arte e Rinascimento" },
  { city: "Lisbona", emoji: "🚋", tag: "Colline e fado" }, { city: "Parigi", emoji: "🥐", tag: "Musei e caffè" },
  { city: "Barcellona", emoji: "🏖️", tag: "Gaudí e mare" }, { city: "Kyoto", emoji: "⛩️", tag: "Templi e giardini" },
  { city: "Praga", emoji: "🏰", tag: "Città da fiaba" }, { city: "Napoli", emoji: "🍕", tag: "Cibo e vulcano" },
];

export default function Home() {
  const { trips, ready } = useTrips();
  const { user } = useAuth();
  const [lat] = useState(45);
  const next = useMemo(() => {
    const act = trips.filter((t) => tripStatus(t.startDate, t.endDate) !== "past").sort((a, b) => a.startDate.localeCompare(b.startDate));
    return act[0];
  }, [trips]);
  const [tip, setTip] = useState<string>("");
  useEffect(() => {
    const s = seasonOf(next?.startDate ?? todayISO(), next?.cities[0]?.lat ?? lat);
    const arr = SEASON_TIPS[s];
    setTip(`${s[0].toUpperCase()}${s.slice(1)} · ${arr[new Date().getDate() % arr.length]}`);
  }, [next, lat]);
  const name = (user?.user_metadata?.name as string | undefined)?.split(" ")[0];

  return (
    <div className="pb-6">
      <section className="relative overflow-hidden bg-gradient-to-br from-brand to-brand2 px-5 pb-10 pt-[calc(2.5rem+env(safe-area-inset-top))] text-brandfg md:rounded-b-[36px] md:pt-12">
        <div className="pointer-events-none absolute -right-10 -top-10 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
        <p className="text-sm font-semibold opacity-80">{name ? `Ciao ${name} 👋` : "Benvenuto 👋"}</p>
        <h1 className="mt-1 max-w-md text-[34px] font-extrabold leading-[1.1] tracking-tight">Dove vuoi andare la prossima volta?</h1>
        <p className="mt-2 max-w-md text-[15px] opacity-85">Luoghi reali, mappa interattiva e un itinerario costruito su misura per te.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/trips/new"><Button variant="secondary" size="lg" className="!border-0 !text-[#0f766e]"><Plus size={20} />Pianifica un viaggio</Button></Link>
          <Link href="/explore"><Button size="lg" className="!bg-white/15 backdrop-blur hover:!bg-white/25"><Compass size={20} />Esplora vicino a me</Button></Link>
        </div>
      </section>

      <div className="space-y-8 px-5 pt-6">
        {!ready ? <Skeleton className="h-56 w-full" /> : next ? (
          <section>
            <div className="mb-3 flex items-center justify-between"><h2 className="text-xl font-bold">Il tuo prossimo viaggio</h2><Link href="/trips" className="flex items-center gap-1 text-sm font-semibold text-brand">Tutti <ArrowRight size={14} /></Link></div>
            <div className="md:max-w-md"><TripCard trip={next} /></div>
          </section>
        ) : null}

        {tip && (
          <Card className="flex gap-3 p-4">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-brandsoft text-brand"><Lightbulb size={20} /></span>
            <div><p className="text-xs font-bold uppercase tracking-wide text-muted">Consiglio di stagione</p><p className="mt-0.5 text-[15px]">{tip}</p></div>
          </Card>
        )}

        <section>
          <h2 className="mb-3 text-xl font-bold">Ispirati</h2>
          <div className="scroll-hide -mx-5 flex gap-3 overflow-x-auto px-5 pb-2">
            {DESTINATIONS.map((d) => (
              <Link key={d.city} href={`/trips/new?city=${encodeURIComponent(d.city)}`} className="group w-40 shrink-0">
                <div className="grid h-44 place-items-end rounded-3xl bg-gradient-to-br from-surface2 to-line p-3 transition group-active:scale-95">
                  <div className="w-full"><div className="text-4xl">{d.emoji}</div><div className="mt-2 font-extrabold">{d.city}</div><div className="text-xs text-muted">{d.tag}</div></div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className="grid gap-3 md:grid-cols-3">
          {[
            { icon: <MapPin size={20} />, t: "Luoghi reali", d: "Dati da OpenStreetMap e Wikipedia: nessun orario o prezzo inventato." },
            { icon: <Compass size={20} />, t: "Mappa e percorsi", d: "A piedi, in bici o in auto, con distanze e tempi tra le tappe." },
            { icon: <Sparkles size={20} />, t: "Assistente AI", d: "Chiedi consigli, riorganizza i giorni, trova alternative se piove." },
          ].map((f) => (
            <Card key={f.t} className="p-4"><span className="grid h-10 w-10 place-items-center rounded-2xl bg-brandsoft text-brand">{f.icon}</span><h3 className="mt-3 font-bold">{f.t}</h3><p className="mt-1 text-sm text-muted">{f.d}</p></Card>
          ))}
        </section>
      </div>
    </div>
  );
}
