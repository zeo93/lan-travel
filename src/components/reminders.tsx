"use client";
import { useEffect } from "react";
import { withBase } from "@/lib/base";
import { daysUntil, formatDate } from "@/lib/dates";
import { lsGet, lsSet } from "@/lib/storage";
import { useTrips } from "./providers";

/**
 * Promemoria locali (Notification API): all'apertura dell'app segnala i viaggi in partenza
 * entro 3 giorni e le attività del giorno. Si attiva dal Profilo (permesso richiesto all'utente).
 * Nota: senza un server push non è possibile notificare ad app chiusa; è documentato nel README.
 */
export const remindersEnabled = () => lsGet<boolean>("tp:reminders", false);
export const setRemindersEnabled = (v: boolean) => lsSet("tp:reminders", v);

async function show(title: string, body: string, url: string, tag: string) {
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) reg.showNotification(title, { body, tag, icon: withBase("/icons/192"), data: { url: withBase(url) } });
  else new Notification(title, { body, tag });
}

export function ReminderWatcher() {
  const { trips, ready } = useTrips();
  useEffect(() => {
    if (!ready || typeof Notification === "undefined" || Notification.permission !== "granted" || !remindersEnabled()) return;
    const sent = lsGet<Record<string, string>>("tp:reminders:sent", {});
    const today = new Date().toISOString().slice(0, 10);
    for (const t of trips) {
      const d = daysUntil(t.startDate);
      if (d >= 0 && d <= 3) {
        const key = `start:${t.id}:${today}`;
        if (!sent[key]) {
          sent[key] = today;
          void show(d === 0 ? `Si parte oggi: ${t.name}` : `${t.name} parte tra ${d} giorn${d === 1 ? "o" : "i"}`, `Dal ${formatDate(t.startDate)} · controlla itinerario e meteo`, `/trips/${t.id}`, key);
        }
      }
      const day = t.days.find((x) => x.date === today);
      if (day?.items.length) {
        const key = `day:${t.id}:${today}`;
        if (!sent[key]) {
          sent[key] = today;
          void show(`Oggi: ${t.name}`, day.items.slice(0, 3).map((i) => t.places[i]?.name).filter(Boolean).join(" → "), `/trips/${t.id}?tab=itinerary`, key);
        }
      }
    }
    lsSet("tp:reminders:sent", sent);
  }, [trips, ready]);
  return null;
}
