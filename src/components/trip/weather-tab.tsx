"use client";
import { Bell, CloudOff } from "lucide-react";
import Link from "next/link";
import { formatDate, seasonOf } from "@/lib/dates";
import { SEASON_TIPS, weatherInfo } from "@/lib/weather";
import { Badge, Card, EmptyState, ErrorBox, Notice, Skeleton } from "../ui";
import type { TripTabProps } from "./types";

export function WeatherTab({ trip, weather, loading, error }: Pick<TripTabProps, "trip" | "weather"> & { loading: boolean; error: string | null }) {
  const season = seasonOf(trip.startDate, trip.cities[0]?.lat ?? 45);
  const historical = weather.some((w) => w.kind === "historical");
  const forecast = weather.some((w) => w.kind === "forecast");
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold">Meteo a {trip.cities[0]?.name}</h2>
      {historical && <Notice tone="info">{forecast ? "Per alcuni giorni la previsione non è ancora disponibile (oltre 16 giorni): mostro i valori reali dello stesso periodo dell'anno scorso come indicazione." : "Le previsioni sono disponibili solo fino a 16 giorni: mostro i valori reali dello stesso periodo dell'anno scorso come indicazione."}</Notice>}
      {loading ? <div className="space-y-2">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
        : error ? <ErrorBox message={error} />
        : !weather.length ? <EmptyState icon={<CloudOff />} title="Dati meteo non disponibili" text="Per questo periodo non ci sono ancora dati. Torna a controllare più vicino alla partenza." />
        : (
          <div className="grid gap-2 sm:grid-cols-2">
            {weather.map((w) => {
              const i = weatherInfo(w.code);
              return (
                <Card key={w.date} className="flex items-center gap-4 p-4">
                  <span className="text-4xl" aria-hidden>{i.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold capitalize">{formatDate(w.date, { weekday: "long", day: "numeric", month: "short" })}</p>
                    <p className="text-sm text-muted">{i.label}{w.precipMm > 0.2 ? ` · ${w.precipMm.toFixed(1)} mm` : ""}{w.precipProb !== undefined ? ` · ${w.precipProb}% pioggia` : ""}</p>
                  </div>
                  <div className="text-right"><p className="text-lg font-extrabold tabular-nums">{Math.round(w.tmax)}°</p><p className="text-sm text-muted tabular-nums">{Math.round(w.tmin)}°</p></div>
                  {w.kind === "historical" && <Badge>storico</Badge>}
                </Card>
              );
            })}
          </div>
        )}
      <Card className="p-4">
        <h3 className="font-bold capitalize">Consigli per la stagione: {season}</h3>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-muted">{SEASON_TIPS[season].map((t) => <li key={t}>{t}</li>)}</ul>
      </Card>
      <Link href="/profile#notifiche" className="flex items-center gap-3 rounded-2xl border border-line p-4 text-sm font-semibold text-brand"><Bell size={18} />Attiva i promemoria del viaggio</Link>
      <p className="text-xs text-muted">Dati meteo: Open-Meteo.com (CC BY 4.0).</p>
    </div>
  );
}
