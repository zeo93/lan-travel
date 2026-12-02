"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell, Download, LogIn, LogOut, Monitor, Moon, Smartphone, Sun, Upload } from "lucide-react";
import { remindersEnabled, setRemindersEnabled } from "@/components/reminders";
import { useAuth, useServices, useTheme, useToast, useTrips } from "@/components/providers";
import { Badge, Button, Card, Segmented } from "@/components/ui";
import type { Trip } from "@/lib/types";

interface InstallEvent extends Event { prompt: () => Promise<void>; }

export default function ProfilePage() {
  const { user, enabled, signOut } = useAuth();
  const { ai, supabase } = useServices();
  const { theme, setTheme } = useTheme();
  const { trips, add } = useTrips();
  const toast = useToast();
  const [notif, setNotif] = useState(false);
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("default");
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    setNotif(remindersEnabled());
    setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
    const h = (e: Event) => { e.preventDefault(); setInstall(e as InstallEvent); };
    addEventListener("beforeinstallprompt", h);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) && !matchMedia("(display-mode: standalone)").matches);
    return () => removeEventListener("beforeinstallprompt", h);
  }, []);

  async function toggleNotif() {
    if (notif) { setRemindersEnabled(false); setNotif(false); return; }
    if (typeof Notification === "undefined") return toast("Notifiche non supportate su questo browser", "error");
    const p = await Notification.requestPermission();
    setPerm(p);
    if (p === "granted") { setRemindersEnabled(true); setNotif(true); toast("Promemoria attivati", "ok"); } else toast("Permesso negato: abilitalo dalle impostazioni del browser", "error");
  }

  const exportJson = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(trips, null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = "viaggi-backup.json"; a.click(); URL.revokeObjectURL(url);
  };
  const importJson = (f?: File) => {
    if (!f) return;
    f.text().then((s) => {
      const arr = JSON.parse(s) as Trip[];
      if (!Array.isArray(arr)) throw new Error();
      const ids = new Set(trips.map((t) => t.id));
      let n = 0;
      for (const t of arr) if (t?.id && t.name && t.days && !ids.has(t.id)) { add(t); n++; }
      toast(`${n} viaggi importati`, "ok");
    }).catch(() => toast("File non valido", "error"));
  };

  return (
    <div className="space-y-5 px-5 pb-8 pt-6 md:pt-10">
      <h1 className="text-3xl font-extrabold tracking-tight">Profilo</h1>

      <Card className="p-5">
        {user ? (
          <div className="flex items-center gap-4">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-brand text-xl font-extrabold text-brandfg">{(user.email ?? "?")[0].toUpperCase()}</span>
            <div className="min-w-0 flex-1"><p className="truncate font-bold">{(user.user_metadata?.name as string) || user.email}</p><p className="truncate text-sm text-muted">{user.email}</p></div>
            <Button variant="secondary" size="sm" onClick={() => signOut().then(() => toast("Disconnesso", "info"))}><LogOut size={16} />Esci</Button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="font-bold">Stai usando l&apos;app senza account</p>
            <p className="text-sm text-muted">{enabled ? "Accedi per sincronizzare i viaggi su tutti i tuoi dispositivi." : "I viaggi sono salvati su questo dispositivo. La sincronizzazione richiede la configurazione di Supabase."}</p>
            {enabled && <Link href="/login"><Button><LogIn size={18} />Accedi o registrati</Button></Link>}
          </div>
        )}
      </Card>

      <Card className="space-y-3 p-5">
        <h2 className="font-bold">Aspetto</h2>
        <Segmented value={theme} onChange={setTheme} options={[
          { value: "light", label: <span className="flex items-center justify-center gap-1.5"><Sun size={15} />Chiaro</span> },
          { value: "dark", label: <span className="flex items-center justify-center gap-1.5"><Moon size={15} />Scuro</span> },
          { value: "system", label: <span className="flex items-center justify-center gap-1.5"><Monitor size={15} />Sistema</span> },
        ]} />
      </Card>

      <Card className="space-y-3 p-5" id="notifiche">
        <h2 className="flex items-center gap-2 font-bold"><Bell size={18} />Promemoria</h2>
        <p className="text-sm text-muted">Ricevi una notifica quando un viaggio sta per iniziare e il giorno stesso con le tappe previste. Le notifiche vengono mostrate quando apri l&apos;app.</p>
        <Button variant={notif ? "secondary" : "primary"} onClick={toggleNotif} disabled={perm === "unsupported"}>{notif ? "Disattiva promemoria" : "Attiva promemoria"}</Button>
        {perm === "denied" && <p className="text-xs text-warn">Le notifiche sono bloccate dal browser.</p>}
      </Card>

      <Card className="space-y-3 p-5">
        <h2 className="flex items-center gap-2 font-bold"><Smartphone size={18} />Installa l&apos;app</h2>
        {install ? <Button onClick={() => install.prompt()}><Download size={18} />Installa sul dispositivo</Button>
          : ios ? <p className="text-sm text-muted">Su iPhone/iPad: tocca <b>Condividi</b> nel browser e poi <b>Aggiungi a Home</b>.</p>
          : <p className="text-sm text-muted">Se il tuo browser lo supporta vedrai qui il pulsante di installazione (oppure usa il menu del browser → “Installa app”). Dopo l&apos;installazione i viaggi salvati funzionano anche offline.</p>}
      </Card>

      <Card className="space-y-3 p-5">
        <h2 className="font-bold">Dati</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={exportJson} disabled={!trips.length}><Download size={16} />Esporta backup</Button>
          <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-2xl border border-line bg-surface px-4 text-[15px] font-semibold"><Upload size={16} />Importa<input type="file" accept="application/json" className="hidden" onChange={(e) => importJson(e.target.files?.[0])} /></label>
        </div>
      </Card>

      <Card className="space-y-2 p-5">
        <h2 className="font-bold">Stato dei servizi</h2>
        <div className="flex flex-wrap gap-2 text-sm">
          <Badge tone="ok">Luoghi, mappe, meteo, percorsi: attivi</Badge>
          <Badge tone={ai ? "ok" : "warn"}>Assistente AI: {ai ? "attivo" : "non configurato"}</Badge>
          <Badge tone={supabase ? "ok" : "warn"}>Account e sincronizzazione: {supabase ? "attivi" : "non configurati"}</Badge>
        </div>
        <p className="pt-2 text-xs text-muted">Dati © OpenStreetMap contributors (ODbL) · Wikipedia/Wikimedia Commons (CC BY-SA) · Meteo Open-Meteo · Percorsi OSRM.</p>
      </Card>
    </div>
  );
}
