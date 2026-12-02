"use client";
import { useEffect, useState } from "react";
import { Copy, Link2, Printer, Share2 } from "lucide-react";
import { formatDate } from "@/lib/dates";
import { fmtTime, computeSchedule } from "@/lib/itinerary";
import { BASE } from "@/lib/base";
import { encodeTrip } from "@/lib/share";
import type { Trip } from "@/lib/types";
import { useToast } from "../providers";
import { Button, Notice, Sheet, Spinner } from "../ui";

function asText(t: Trip): string {
  const lines = [`🧭 ${t.name}`, `${t.cities.map((c) => c.name).join(", ")} · ${formatDate(t.startDate)} – ${formatDate(t.endDate)}`, ""];
  t.days.forEach((d, i) => {
    lines.push(`Giorno ${i + 1} – ${formatDate(d.date, { weekday: "long", day: "numeric", month: "long" })}`);
    const sch = computeSchedule(d, t.places);
    sch.items.forEach((s) => lines.push(`  ${fmtTime(s.start)} ${t.places[s.id]?.name ?? ""}`));
    if (!d.items.length) lines.push("  (libero)");
    lines.push("");
  });
  return lines.join("\n");
}

export function ShareSheet({ trip, open, onClose }: { trip: Trip; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setUrl(null);
    encodeTrip(trip).then((s) => setUrl(`${location.origin}${BASE}/share#${s}`)).catch(() => setUrl(""));
  }, [open, trip]);

  const copy = async (text: string, msg: string) => {
    try { await navigator.clipboard.writeText(text); toast(msg, "ok"); } catch { toast("Copia non riuscita: seleziona e copia manualmente", "error"); }
  };
  const nativeShare = async () => {
    try { await navigator.share({ title: trip.name, text: `Guarda il mio itinerario: ${trip.name}`, url: url ?? undefined }); } catch { /* annullato */ }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Condividi il viaggio">
      <div className="space-y-3">
        <p className="text-sm text-muted">Chi apre il link vede l&apos;itinerario in sola lettura (senza bisogno di un account) e può salvarne una copia.</p>
        {url === null ? <div className="flex justify-center py-4"><Spinner /></div> : url === "" ? <Notice>Impossibile generare il link.</Notice> : (
          <>
            <div className="flex gap-2">
              <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Link di condivisione" className="h-11 min-w-0 flex-1 truncate rounded-2xl border border-line bg-surface2 px-3 text-sm" />
              <Button onClick={() => copy(url, "Link copiato")}><Link2 size={16} />Copia</Button>
            </div>
            {typeof navigator !== "undefined" && "share" in navigator && <Button variant="secondary" className="w-full" onClick={nativeShare}><Share2 size={18} />Condividi con…</Button>}
          </>
        )}
        <Button variant="secondary" className="w-full" onClick={() => copy(asText(trip), "Itinerario copiato come testo")}><Copy size={18} />Copia come testo (WhatsApp, e-mail…)</Button>
        <Button variant="secondary" className="w-full" onClick={() => { onClose(); setTimeout(() => window.print(), 300); }}><Printer size={18} />Esporta in PDF / stampa</Button>
        <p className="text-xs text-muted">Per il PDF scegli “Salva come PDF” come stampante. Il link contiene i dati dell&apos;itinerario: chiunque lo riceva può vederli.</p>
      </div>
    </Sheet>
  );
}
