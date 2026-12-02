"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Bot, Send, Sparkles, User } from "lucide-react";
import clsx from "clsx";
import { api, ApiError } from "@/lib/api";
import { todayISO } from "@/lib/dates";
import { computeSchedule, fmtTime } from "@/lib/itinerary";
import { lsGet, lsSet } from "@/lib/storage";
import * as ops from "@/lib/tripOps";
import type { AiAction, ChatMessage, Place } from "@/lib/types";
import { useServices, useToast } from "../providers";
import { Notice } from "../ui";
import type { TripTabProps } from "./types";

const SUGGESTIONS = [
  "Cosa posso visitare in questi giorni?",
  "Quali sono i posti meno conosciuti?",
  "Quali ristoranti tipici mi consigli?",
  "Cosa posso fare se piove?",
  "Quali attività sono gratuite?",
  "Riorganizza l'itinerario per ridurre gli spostamenti",
  "Cosa mi consigli di fare questa sera?",
];

export function ChatTab({ trip, update, pool, weather, lookup, pending, clearPending, addExtra }: TripTabProps & { pending: string | null; clearPending: () => void; addExtra: (p: Place[]) => void }) {
  const { ai, loaded } = useServices();
  const toast = useToast();
  const key = `tp:chat:${trip.id}`;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const sending = useRef(false);

  useEffect(() => setMessages(lsGet<ChatMessage[]>(key, [])), [key]);
  useEffect(() => { lsSet(key, messages.slice(-30)); end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, busy, key]);

  const context = useMemo(() => {
    const days = trip.days.map((d) => {
      const sch = computeSchedule(d, trip.places);
      return { date: d.date, items: sch.items.map((s) => ({ id: s.id, name: trip.places[s.id]?.name ?? s.id, category: trip.places[s.id]?.category ?? "attraction", start: fmtTime(s.start) })) };
    });
    const candidates = pool.filter((p) => !trip.selected.includes(p.id) && !trip.excluded.includes(p.id)).slice(0, 45)
      .map((p) => ({ id: p.id, name: p.name, category: p.category, cost: p.cost, lat: +p.lat.toFixed(5), lon: +p.lon.toFixed(5), openingHours: p.openingHours?.slice(0, 80), durationMin: p.durationMin }));
    return {
      name: trip.name, startDate: trip.startDate, endDate: trip.endDate,
      cities: trip.cities.map((c) => ({ name: c.name, lat: c.lat, lon: c.lon })), travelers: trip.travelers, budget: trip.budget,
      types: trip.types, days, candidates, now: todayISO(),
      weather: weather.map((w) => ({ date: w.date, tmax: w.tmax, precipMm: w.precipMm, kind: w.kind })),
    };
  }, [trip, pool, weather]);

  async function send(text: string) {
    const t = text.trim();
    if (!t || sending.current) return;
    sending.current = true;
    const next = [...messages, { role: "user" as const, content: t }];
    setMessages(next); setInput(""); setBusy(true); setError(null);
    try {
      const r = await api<{ reply: string; actions: AiAction[]; newPlaces: Place[] }>("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.slice(-12), context }),
      });
      if (r.newPlaces?.length) addExtra(r.newPlaces);
      if (r.actions.length) {
        const map = new Map([...pool, ...(r.newPlaces ?? [])].map((p) => [p.id, p]));
        update((tr) => ops.applyActions(tr, r.actions, (id) => map.get(id) ?? lookup(id)));
        toast("Itinerario aggiornato dall'assistente", "ok");
      }
      setMessages([...next, { role: "assistant", content: r.reply }]);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Errore di comunicazione con l'assistente");
    } finally { setBusy(false); sending.current = false; }
  }

  useEffect(() => { if (pending && ai) { const p = pending; clearPending(); void send(p); } else if (pending && loaded && !ai) clearPending(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [pending, ai, loaded]);

  return (
    <div className="flex min-h-[60dvh] flex-col">
      {loaded && !ai && (
        <Notice>L&apos;assistente AI non è ancora attivo: imposta <code className="font-mono">ANTHROPIC_API_KEY</code> sul server (vedi README). Il resto dell&apos;app funziona senza.</Notice>
      )}
      <div className="flex-1 space-y-3 py-4" aria-live="polite">
        {!messages.length && (
          <div className="rounded-3xl bg-brandsoft p-5">
            <div className="flex items-center gap-2 font-bold text-brand"><Sparkles size={18} />Il tuo assistente di viaggio</div>
            <p className="mt-1 text-sm">Conosco il tuo viaggio a <b>{trip.cities.map((c) => c.name).join(", ")}</b>, le date, il meteo e il tuo itinerario. Chiedimi consigli o di modificare i giorni.</p>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={clsx("flex gap-2", m.role === "user" && "flex-row-reverse")}>
            <span className={clsx("grid h-8 w-8 shrink-0 place-items-center rounded-full", m.role === "user" ? "bg-fg text-bg" : "bg-brand text-brandfg")}>{m.role === "user" ? <User size={16} /> : <Bot size={16} />}</span>
            <div className={clsx("max-w-[85%] whitespace-pre-wrap rounded-3xl px-4 py-2.5 text-[15px] leading-relaxed", m.role === "user" ? "rounded-tr-lg bg-brand text-brandfg" : "rounded-tl-lg bg-surface2")}>{m.content}</div>
          </div>
        ))}
        {busy && <div className="flex gap-2"><span className="grid h-8 w-8 place-items-center rounded-full bg-brand text-brandfg"><Bot size={16} /></span><div className="flex items-center gap-1 rounded-3xl bg-surface2 px-4 py-3" aria-label="L'assistente sta scrivendo">{[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${i * 0.15}s` }} />)}</div></div>}
        {error && <Notice>{error}</Notice>}
        <div ref={end} />
      </div>
      <div className="sticky bottom-[calc(var(--nav-h)+env(safe-area-inset-bottom))] -mx-5 space-y-2 border-t border-line bg-bg/95 px-5 pb-3 pt-3 backdrop-blur md:bottom-0">
        <div className="scroll-hide -mx-5 flex gap-2 overflow-x-auto px-5">
          {SUGGESTIONS.map((s) => <button key={s} disabled={busy || !ai} onClick={() => send(s)} className="shrink-0 rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-medium transition active:scale-95 disabled:opacity-50">{s}</button>)}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); void send(input); }} className="flex gap-2">
          <input value={input} onChange={(e) => setInput(e.target.value)} maxLength={1000} placeholder={ai ? "Scrivi un messaggio…" : "Assistente non configurato"} disabled={!ai} aria-label="Messaggio per l'assistente"
            className="h-12 min-w-0 flex-1 rounded-2xl border border-line bg-surface px-4 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25 disabled:opacity-60" />
          <button type="submit" disabled={busy || !input.trim() || !ai} aria-label="Invia" className="grid h-12 w-12 place-items-center rounded-2xl bg-brand text-brandfg transition active:scale-90 disabled:opacity-40"><Send size={18} /></button>
        </form>
      </div>
    </div>
  );
}
