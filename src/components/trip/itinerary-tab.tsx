"use client";
import Link from "next/link";
import { useMemo } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, Bike, Car, Clock, Footprints, Printer, Share2, Sparkles, Trash2, Wand2 } from "lucide-react";
import clsx from "clsx";
import { CATEGORY_META } from "@/lib/constants";
import { formatDate } from "@/lib/dates";
import { formatDistance, formatDuration } from "@/lib/geo";
import { computeSchedule, dayDistance, fmtTime, swapInDay } from "@/lib/itinerary";
import { hoursLabel } from "@/lib/placeUi";
import * as ops from "@/lib/tripOps";
import type { TravelMode } from "@/lib/types";
import { weatherInfo } from "@/lib/weather";
import { useToast } from "../providers";
import { Badge, Button, Card, EmptyState, Segmented } from "../ui";
import type { TripTabProps } from "./types";

const ISSUE: Record<string, string> = { closed: "Chiuso in questo giorno", "outside-hours": "Fuori orario di apertura", late: "Termina molto tardi" };
const OUTDOOR = new Set(["nature", "attraction", "monument"]);

export function ItineraryTab({ trip, update, weather, mode, setMode, onShare, onGoDiscover, onAskAi }: TripTabProps & {
  mode: TravelMode; setMode: (m: TravelMode) => void; onShare: () => void; onGoDiscover: () => void; onAskAi: (p: string) => void;
}) {
  const toast = useToast();
  const schedules = useMemo(() => trip.days.map((d) => computeSchedule(d, trip.places, mode)), [trip.days, trip.places, mode]);
  const total = trip.selected.length;

  if (!total) {
    return (
      <EmptyState icon={<Sparkles />} title="Il tuo itinerario è vuoto" text="Aggiungi attività dalla sezione Scopri: le distribuiremo automaticamente sui giorni, raggruppando i luoghi vicini."
        action={<Button onClick={onGoDiscover}>Scopri cosa fare</Button>} />
    );
  }

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center gap-2">
        <Button onClick={() => { update(ops.reorganize); toast("Itinerario riorganizzato per ridurre gli spostamenti", "ok"); }}><Wand2 size={18} />Riorganizza automaticamente</Button>
        <Button variant="secondary" onClick={() => window.print()}><Printer size={18} />PDF</Button>
        <Button variant="secondary" onClick={onShare}><Share2 size={18} />Condividi</Button>
      </div>
      <div className="no-print flex items-center justify-between gap-3">
        <p className="text-sm text-muted">{total} attività · {trip.days.length} giorni</p>
        <Segmented<TravelMode> className="w-60" value={mode} onChange={setMode} options={[
          { value: "foot", label: <span className="flex items-center justify-center gap-1"><Footprints size={14} />Piedi</span> },
          { value: "bike", label: <span className="flex items-center justify-center gap-1"><Bike size={14} />Bici</span> },
          { value: "car", label: <span className="flex items-center justify-center gap-1"><Car size={14} />Auto</span> },
        ]} />
      </div>
      <p className="no-print text-xs text-muted">Tempi di spostamento stimati sulla distanza in linea d&apos;aria (×1,3). Per percorsi reali apri la sezione Mappa.</p>

      <div className="no-print space-y-6">
        {trip.days.map((day, di) => {
          const sch = schedules[di];
          const w = weather.find((x) => x.date === day.date);
          const wi = w ? weatherInfo(w.code) : null;
          const outdoors = day.items.filter((id) => OUTDOOR.has(trip.places[id]?.category ?? "")).length;
          return (
            <section key={day.date} aria-labelledby={`d${di}`}>
              <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 id={`d${di}`} className="text-xl font-extrabold">Giorno {di + 1}</h2>
                <span className="text-sm capitalize text-muted">{formatDate(day.date, { weekday: "long", day: "numeric", month: "long" })}</span>
                {wi && w && <span className="ml-auto flex items-center gap-1 text-sm font-semibold" title={wi.label}>{wi.emoji} {Math.round(w.tmax)}°/{Math.round(w.tmin)}°{w.kind === "historical" ? " (storico)" : ""}</span>}
              </div>
              {day.items.length > 0 && (
                <div className="mb-3 flex flex-wrap gap-1.5 text-xs">
                  <Badge><Footprints size={12} />{formatDistance(dayDistance(day, trip.places))}</Badge>
                  <Badge><Clock size={12} />visite {formatDuration(sch.totalVisitMin)}</Badge>
                  <Badge>spostamenti ~{formatDuration(sch.totalTravelMin)}</Badge>
                  {sch.overloaded && <Badge tone="warn"><AlertTriangle size={12} />Giornata molto piena</Badge>}
                </div>
              )}
              {w && weatherInfo(w.code).rainy && outdoors >= 2 && (
                <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl bg-warnsoft px-4 py-3 text-sm text-warn">
                  <span>🌧️ Pioggia {w.kind === "forecast" ? "prevista" : "frequente in questo periodo"}: hai {outdoors} tappe all&apos;aperto.</span>
                  <button className="font-bold underline" onClick={() => onAskAi(`Il giorno ${di + 1} potrebbe piovere. Proponimi alternative al chiuso e sistema l'itinerario di quel giorno.`)}>Chiedi alternative all&apos;AI</button>
                </div>
              )}

              {day.items.length === 0 ? (
                <Card className="border-dashed p-5 text-center text-sm text-muted shadow-none">Giorno libero. Aggiungi attività dalla sezione Scopri.</Card>
              ) : (
                <ol className="relative space-y-0">
                  {sch.items.map((it, ii) => {
                    const p = trip.places[it.id];
                    if (!p) return null;
                    const m = CATEGORY_META[p.category];
                    const hrs = hoursLabel(p, day.date);
                    return (
                      <li key={it.id}>
                        {ii > 0 && (
                          <div className="ml-[22px] flex items-center gap-2 border-l-2 border-dashed border-line py-2 pl-7 text-xs text-muted">
                            {mode === "foot" ? <Footprints size={13} /> : mode === "bike" ? <Bike size={13} /> : <Car size={13} />}
                            {it.travelMin} min · {formatDistance(it.travelM)}
                            {it.waitMin > 20 && <span className="rounded-full bg-surface2 px-2 py-0.5">tempo libero {formatDuration(it.waitMin)}</span>}
                          </div>
                        )}
                        <div className="flex gap-3">
                          <div className="flex w-11 shrink-0 flex-col items-center">
                            <span className="grid h-11 w-11 place-items-center rounded-2xl text-lg text-white shadow" style={{ background: m.color }} aria-hidden>{ii + 1}</span>
                          </div>
                          <Card className="min-w-0 flex-1 p-3.5">
                            <div className="flex items-start gap-3">
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold tabular-nums text-brand">{fmtTime(it.start)} – {fmtTime(it.end)}</p>
                                <Link href={`/place/${p.id}?trip=${trip.id}`} className="mt-0.5 block font-bold leading-snug hover:underline">{p.name}</Link>
                                <p className="mt-0.5 text-xs text-muted">{m.emoji} {m.label} · ~{formatDuration(p.durationMin)}{hrs.tone !== "neutral" || p.openingHours ? ` · ${hrs.text}` : ""}</p>
                                {it.issue && <p className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-warn"><AlertTriangle size={13} />{ISSUE[it.issue]}: valuta di spostarlo</p>}
                                {p.closedNote && <p className="mt-1 text-xs font-semibold text-warn">⚠ {p.closedNote}</p>}
                              </div>
                              <div className="flex shrink-0 flex-col items-center gap-0.5">
                                <button aria-label="Sposta su" disabled={ii === 0} onClick={() => update((t) => ({ ...t, days: swapInDay(t.days, di, ii, ii - 1) }))} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface2 disabled:opacity-25"><ArrowUp size={16} /></button>
                                <button aria-label="Sposta giù" disabled={ii === day.items.length - 1} onClick={() => update((t) => ({ ...t, days: swapInDay(t.days, di, ii, ii + 1) }))} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-surface2 disabled:opacity-25"><ArrowDown size={16} /></button>
                              </div>
                            </div>
                            <div className="mt-2.5 flex items-center gap-2 border-t border-line pt-2.5">
                              <label className="flex items-center gap-1.5 text-xs text-muted">Giorno
                                <select value={di} aria-label={`Sposta ${p.name} in un altro giorno`} onChange={(e) => update((t) => ops.moveTo(t, p.id, Number(e.target.value)))} className="h-8 rounded-lg border border-line bg-surface px-2 text-xs font-semibold text-fg">
                                  {trip.days.map((_, i) => <option key={i} value={i}>{i + 1}</option>)}
                                </select>
                              </label>
                              <button onClick={() => { update((t) => ops.removePlace(t, p.id)); toast("Attività rimossa", "info"); }} className="ml-auto flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-danger hover:bg-danger/10"><Trash2 size={14} />Rimuovi</button>
                            </div>
                          </Card>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          );
        })}
      </div>

      {/* Versione per la stampa / esportazione PDF */}
      <div className="print-only">
        <h1 style={{ fontSize: 24, fontWeight: 800 }}>{trip.name}</h1>
        <p>{trip.cities.map((c) => c.name).join(", ")} · {formatDate(trip.startDate)} – {formatDate(trip.endDate)} · {trip.travelers} persone</p>
        {trip.days.map((d, di) => (
          <div key={d.date} className="print-break" style={{ marginTop: 18 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, borderBottom: "1px solid #999" }}>Giorno {di + 1} – {formatDate(d.date, { weekday: "long", day: "numeric", month: "long" })}</h2>
            {schedules[di].items.map((it) => { const p = trip.places[it.id]; return p ? (
              <p key={it.id} style={{ margin: "6px 0" }}><b>{fmtTime(it.start)}</b> {p.name} <i>({CATEGORY_META[p.category].label}, ~{formatDuration(p.durationMin)})</i>{p.address ? <><br /><small>{p.address}</small></> : null}{p.openingHours ? <><br /><small>Orari: {p.openingHours}</small></> : null}</p>
            ) : null; })}
            {!d.items.length && <p><i>Giorno libero</i></p>}
          </div>
        ))}
        <p style={{ marginTop: 20, fontSize: 10 }}>Dati © OpenStreetMap contributors, Wikipedia. Verifica orari e prezzi sui siti ufficiali.</p>
      </div>
    </div>
  );
}

export { clsx };
