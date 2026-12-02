"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { TripForm } from "@/components/trip-form";
import { useToast, useTrips } from "@/components/providers";
import { Button, Skeleton } from "@/components/ui";
import { api, qs } from "@/lib/api";
import { createTrip } from "@/lib/tripOps";
import { todayISO } from "@/lib/dates";
import type { City } from "@/lib/types";
import { lsSet } from "@/lib/storage";

function NewTrip() {
  const router = useRouter();
  const sp = useSearchParams();
  const { add } = useTrips();
  const toast = useToast();
  const [preCity, setPreCity] = useState<City[] | null>(sp.get("city") ? null : []);

  useEffect(() => {
    const c = sp.get("city");
    if (!c) return;
    api<{ results: City[] }>(`/api/geocode?${qs({ q: c })}`).then((r) => setPreCity(r.results.slice(0, 1))).catch(() => setPreCity([]));
  }, [sp]);

  return (
    <div className="px-5 pb-10 pt-6 md:pt-10">
      <Button variant="ghost" size="sm" onClick={() => router.back()} className="-ml-3 mb-2"><ArrowLeft size={18} />Indietro</Button>
      <h1 className="text-3xl font-extrabold tracking-tight">Nuovo viaggio</h1>
      <p className="mb-6 mt-1 text-muted">Dimmi dove, quando e cosa ti piace: al resto pensiamo noi.</p>
      <div className="max-w-xl">
        {preCity === null ? <Skeleton className="h-64 w-full" /> : (
          <TripForm min={todayISO()} initial={{ cities: preCity }} submitLabel="Crea viaggio e scopri i luoghi"
            onSubmit={(v) => { const t = createTrip(v); add(t); lsSet("tp:active", t.id); toast("Viaggio creato!", "ok"); router.push(`/trips/${t.id}`); }} />
        )}
      </div>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<div className="p-5"><Skeleton className="h-96 w-full" /></div>}><NewTrip /></Suspense>;
}
