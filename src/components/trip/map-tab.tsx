"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Bike, Bus, Car, ExternalLink, Footprints, Layers, LocateFixed } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { CATEGORY_META } from "@/lib/constants";
import { formatDistance, formatDuration } from "@/lib/geo";
import type { TravelMode } from "@/lib/types";
import { MapView, type MapMarker, type MapRoute } from "../map-dynamic";
import { Chip, Notice, Segmented, Spinner } from "../ui";
import type { TripTabProps } from "./types";

const DAY_COLORS = ["#0f766e", "#e11d48", "#7c3aed", "#ea580c", "#2563eb", "#16a34a", "#db2777", "#ca8a04"];

interface RouteRes { distance: number; duration: number; geometry: [number, number][]; legs: { distance: number; duration: number }[]; }

export function MapTab({ trip, pool, mode, setMode, height = "h-[58dvh]" }: Pick<TripTabProps, "trip" | "pool"> & { mode: TravelMode; setMode: (m: TravelMode) => void; height?: string }) {
  const router = useRouter();
  const [day, setDay] = useState<number | "all">("all");
  const [others, setOthers] = useState(false);
  const [routes, setRoutes] = useState<Record<number, RouteRes>>({});
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [user, setUser] = useState<{ lat: number; lon: number } | null>(null);

  const dayIdx = day === "all" ? trip.days.map((_, i) => i) : [day];

  const markers = useMemo<MapMarker[]>(() => {
    const out: MapMarker[] = [];
    const inItin = new Set<string>();
    trip.days.forEach((d, di) => {
      if (day !== "all" && day !== di) return;
      d.items.forEach((id, i) => {
        const p = trip.places[id];
        if (!p) return;
        inItin.add(id);
        out.push({ id, lat: p.lat, lon: p.lon, name: p.name, category: p.category, n: i + 1, subtitle: `Giorno ${di + 1}`, color: day === "all" ? DAY_COLORS[di % DAY_COLORS.length] : undefined, href: `/place/${id}?trip=${trip.id}` });
      });
    });
    if (others) {
      for (const p of pool.slice(0, 80)) if (!inItin.has(p.id) && !trip.excluded.includes(p.id) && !trip.selected.includes(p.id))
        out.push({ id: p.id, lat: p.lat, lon: p.lon, name: p.name, category: p.category, color: "#94a3b8", subtitle: "Non in itinerario", href: `/place/${p.id}?trip=${trip.id}` });
    }
    return out;
  }, [trip, day, others, pool]);

  // percorsi reali (OSRM) per ogni giorno visibile
  const sig = dayIdx.map((i) => trip.days[i].items.join(",")).join("|") + mode;
  useEffect(() => {
    let dead = false;
    const targets = dayIdx.filter((i) => trip.days[i].items.filter((id) => trip.places[id]).length >= 2).slice(0, 8);
    if (!targets.length) { setRoutes({}); setErr(null); return; }
    setLoading(true); setErr(null);
    Promise.all(targets.map(async (i) => {
      const pts = trip.days[i].items.map((id) => trip.places[id]).filter(Boolean).map((p) => ({ lat: p.lat, lon: p.lon }));
      const r = await api<RouteRes>("/api/route", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ points: pts.slice(0, 25), mode }) });
      return [i, r] as const;
    }))
      .then((rs) => !dead && setRoutes(Object.fromEntries(rs)))
      .catch((e) => { if (!dead) { setRoutes({}); setErr(e instanceof ApiError ? e.message : "Percorso non disponibile"); } })
      .finally(() => !dead && setLoading(false));
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const routeLines = useMemo<MapRoute[]>(() => Object.entries(routes).map(([i, r]) => ({ points: r.geometry, color: day === "all" ? DAY_COLORS[Number(i) % DAY_COLORS.length] : undefined })), [routes, day]);
  const locate = () => navigator.geolocation?.getCurrentPosition((p) => setUser({ lat: p.coords.latitude, lon: p.coords.longitude }), () => setErr("Posizione non disponibile: controlla i permessi"), { enableHighAccuracy: true, timeout: 8000 });

  const focusDay = day === "all" ? null : day;
  const focusRoute = focusDay !== null ? routes[focusDay] : null;
  const names = focusDay !== null ? trip.days[focusDay].items.map((id) => trip.places[id]).filter(Boolean) : [];
  const gmapsTransit = names.length >= 2
    ? `https://www.google.com/maps/dir/?api=1&travelmode=transit&origin=${names[0].lat},${names[0].lon}&destination=${names[names.length - 1].lat},${names[names.length - 1].lon}${names.length > 2 ? `&waypoints=${names.slice(1, -1).map((p) => `${p.lat},${p.lon}`).join("%7C")}` : ""}`
    : null;

  return (
    <div className="space-y-3">
      <div className="scroll-hide -mx-5 flex gap-2 overflow-x-auto px-5">
        <Chip active={day === "all"} onClick={() => setDay("all")}>Tutti i giorni</Chip>
        {trip.days.map((d, i) => <Chip key={d.date} active={day === i} onClick={() => setDay(i)}><span className="h-2.5 w-2.5 rounded-full" style={{ background: DAY_COLORS[i % DAY_COLORS.length] }} />Giorno {i + 1}</Chip>)}
      </div>
      <Segmented<TravelMode | "transit"> value={mode} onChange={(v) => { if (v === "transit") { if (gmapsTransit) window.open(gmapsTransit, "_blank", "noopener"); else setErr("Seleziona un giorno con almeno 2 tappe per aprire i mezzi pubblici"); } else setMode(v); }}
        options={[
          { value: "foot", label: <span className="flex items-center justify-center gap-1"><Footprints size={14} />Piedi</span> },
          { value: "bike", label: <span className="flex items-center justify-center gap-1"><Bike size={14} />Bici</span> },
          { value: "car", label: <span className="flex items-center justify-center gap-1"><Car size={14} />Auto</span> },
          { value: "transit", label: <span className="flex items-center justify-center gap-1"><Bus size={14} />Mezzi</span>, title: "Apre Google Maps con il percorso in trasporto pubblico" },
        ]} />

      <div className={`relative overflow-hidden rounded-3xl border border-line ${height} min-h-80`}>
        <MapView markers={markers} routes={routeLines} center={trip.cities[0]} selectedId={selected} onSelect={setSelected} onOpen={(h) => router.push(h)} user={user} />
        <div className="absolute left-3 top-3 z-[400] flex flex-col gap-2">
          <button onClick={locate} aria-label="La mia posizione" className="grid h-10 w-10 place-items-center rounded-xl bg-surface text-fg shadow-card"><LocateFixed size={18} /></button>
          <button onClick={() => setOthers(!others)} aria-pressed={others} aria-label="Mostra altri luoghi" title="Mostra altri luoghi suggeriti" className={`grid h-10 w-10 place-items-center rounded-xl shadow-card ${others ? "bg-brand text-brandfg" : "bg-surface text-fg"}`}><Layers size={18} /></button>
        </div>
        {loading && <div className="absolute right-3 top-3 z-[400] rounded-full bg-surface p-2 shadow-card"><Spinner className="h-5 w-5" /></div>}
      </div>

      {err && <Notice>{err}</Notice>}
      {!trip.selected.length && <Notice tone="info">Aggiungi attività dalla sezione Scopri: appariranno qui in automatico sulla mappa.</Notice>}

      {focusRoute ? (
        <div className="space-y-2 rounded-3xl border border-line bg-surface p-4">
          <div className="flex items-baseline justify-between"><h3 className="font-bold">Percorso Giorno {focusDay! + 1}</h3><span className="text-sm text-muted">{formatDistance(focusRoute.distance)} · {formatDuration(focusRoute.duration / 60)}</span></div>
          <ol className="space-y-1.5 text-sm">
            {names.map((p, i) => (
              <li key={p.id} className="flex items-start gap-2">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white" style={{ background: CATEGORY_META[p.category].color }}>{i + 1}</span>
                <span className="flex-1"><button onClick={() => setSelected(p.id)} className="text-left font-semibold">{p.name}</button>
                  {focusRoute.legs[i] && <span className="block text-xs text-muted">→ prossima tappa: {formatDistance(focusRoute.legs[i].distance)}, {formatDuration(focusRoute.legs[i].duration / 60)}</span>}</span>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-3 pt-1 text-sm font-semibold text-brand">
            {gmapsTransit && <a href={gmapsTransit} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1"><ExternalLink size={14} />Mezzi pubblici su Google Maps</a>}
          </div>
        </div>
      ) : day === "all" && Object.keys(routes).length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {Object.entries(routes).map(([i, r]) => (
            <button key={i} onClick={() => setDay(Number(i))} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left">
              <span className="h-3 w-3 rounded-full" style={{ background: DAY_COLORS[Number(i) % DAY_COLORS.length] }} />
              <span className="flex-1 font-semibold">Giorno {Number(i) + 1}</span><span className="text-sm text-muted">{formatDistance(r.distance)} · {formatDuration(r.duration / 60)}</span>
            </button>
          ))}
        </div>
      )}
      <p className="text-center text-xs text-muted">Mappa © OpenStreetMap contributors · Percorsi: OSRM / routing.openstreetmap.de</p>
    </div>
  );
}
