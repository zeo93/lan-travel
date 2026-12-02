"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Home, Luggage, Map as MapIcon, MapPin, User, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { useTrips } from "./providers";
import { ReminderWatcher } from "./reminders";

const NAV = [
  { href: "/", label: "Home", icon: Home },
  { href: "/trips", label: "I miei viaggi", short: "Viaggi", icon: Luggage },
  { href: "/explore", label: "Esplora", icon: Compass },
  { href: "/map", label: "Mappa", icon: MapIcon },
  { href: "/profile", label: "Profilo", icon: User },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

function useOnline() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    setOn(navigator.onLine);
    const a = () => setOn(true), b = () => setOn(false);
    addEventListener("online", a); addEventListener("offline", b);
    return () => { removeEventListener("online", a); removeEventListener("offline", b); };
  }, []);
  return on;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const online = useOnline();
  const { syncing } = useTrips();
  const bare = path.startsWith("/share") || path.startsWith("/login") || path.startsWith("/reset-password");

  return (
    <div className="min-h-dvh md:pl-64">
      <ReminderWatcher />
      {/* Sidebar desktop */}
      <aside className="no-print fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-line bg-surface p-5 md:flex">
        <Link href="/" className="mb-8 flex items-center gap-3 px-2">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-brand to-brand2 text-brandfg"><MapPin size={20} /></span>
          <span className="text-lg font-extrabold leading-tight tracking-tight">AI Travel<br />Planner</span>
        </Link>
        <nav className="flex flex-col gap-1">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={isActive(path, n.href) ? "page" : undefined}
              className={clsx("flex items-center gap-3 rounded-2xl px-4 py-3 font-semibold transition", isActive(path, n.href) ? "bg-brandsoft text-brand" : "text-muted hover:bg-surface2 hover:text-fg")}>
              <n.icon size={20} />{n.label}
            </Link>
          ))}
        </nav>
        <p className="mt-auto px-2 text-xs text-muted">{syncing ? "Sincronizzazione…" : "Dati: OpenStreetMap, Wikipedia, Open-Meteo"}</p>
      </aside>

      {!online && (
        <div className="no-print sticky top-0 z-50 flex items-center justify-center gap-2 bg-warnsoft px-4 py-2 text-sm font-semibold text-warn pt-safe">
          <WifiOff size={16} /> Sei offline: puoi consultare i viaggi salvati
        </div>
      )}

      <main className={clsx("mx-auto w-full", bare ? "" : "max-w-5xl pb-[calc(var(--nav-h)+env(safe-area-inset-bottom)+16px)] md:pb-10")}>{children}</main>

      {/* Barra inferiore mobile */}
      {!bare && (
        <nav className="no-print fixed inset-x-0 bottom-0 z-50 border-t border-line bg-surface/90 backdrop-blur-xl pb-safe md:hidden" aria-label="Navigazione principale">
          <ul className="mx-auto grid h-[var(--nav-h)] max-w-lg grid-cols-5">
            {NAV.map((n) => {
              const a = isActive(path, n.href);
              return (
                <li key={n.href}>
                  <Link href={n.href} aria-current={a ? "page" : undefined} className={clsx("flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition active:scale-90", a ? "text-brand" : "text-muted")}>
                    <span className={clsx("grid h-7 w-12 place-items-center rounded-full transition", a && "bg-brandsoft")}><n.icon size={20} strokeWidth={a ? 2.4 : 2} /></span>
                    {n.short ?? n.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}
