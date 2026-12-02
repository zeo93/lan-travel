"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { BASE, withBase } from "@/lib/base";
import { getSupabase, supabaseConfigured } from "@/lib/supabase/client";
import { clearLocalTrips, loadLocalTrips, lsGet, lsSet, saveLocalTrips } from "@/lib/storage";
import * as ops from "@/lib/tripOps";
import type { Trip } from "@/lib/types";
import { CheckCircle2, CircleAlert, Info } from "lucide-react";

/* ───────────── Tema ───────────── */
type Theme = "light" | "dark" | "system";
const ThemeCtx = createContext<{ theme: Theme; setTheme: (t: Theme) => void }>({ theme: "system", setTheme: () => {} });
export const useTheme = () => useContext(ThemeCtx);

function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("system");
  useEffect(() => setThemeState(lsGet<Theme>("tp:theme", "system")), []);
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => document.documentElement.classList.toggle("dark", theme === "dark" || (theme === "system" && mq.matches));
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);
  const setTheme = useCallback((t: Theme) => { setThemeState(t); lsSet("tp:theme", t); }, []);
  return <ThemeCtx.Provider value={{ theme, setTheme }}>{children}</ThemeCtx.Provider>;
}

/* ───────────── Toast ───────────── */
type ToastKind = "ok" | "error" | "info";
const ToastCtx = createContext<(msg: string, kind?: ToastKind) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string; kind: ToastKind }[]>([]);
  const n = useRef(0);
  const push = useCallback((msg: string, kind: ToastKind = "info") => {
    const id = ++n.current;
    setItems((s) => [...s.slice(-2), { id, msg, kind }]);
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), 3600);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="no-print pointer-events-none fixed inset-x-0 bottom-[calc(var(--nav-h)+env(safe-area-inset-bottom)+12px)] z-[100] flex flex-col items-center gap-2 px-4 md:bottom-6" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="anim-rise pointer-events-auto flex max-w-md items-center gap-2 rounded-2xl bg-fg px-4 py-3 text-sm font-medium text-bg shadow-card">
            {t.kind === "ok" ? <CheckCircle2 size={18} className="shrink-0 text-ok" /> : t.kind === "error" ? <CircleAlert size={18} className="shrink-0 text-danger" /> : <Info size={18} className="shrink-0" />}
            {t.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ───────────── Stato dei servizi ───────────── */
interface Services { ai: boolean; supabase: boolean; loaded: boolean; }
const ServicesCtx = createContext<Services>({ ai: false, supabase: supabaseConfigured, loaded: false });
export const useServices = () => useContext(ServicesCtx);

function ServicesProvider({ children }: { children: React.ReactNode }) {
  const [s, setS] = useState<Services>({ ai: false, supabase: supabaseConfigured, loaded: false });
  useEffect(() => {
    fetch(withBase("/api/status")).then((r) => r.json()).then((j) => setS({ ai: !!j.ai, supabase: supabaseConfigured, loaded: true })).catch(() => setS((x) => ({ ...x, loaded: true })));
  }, []);
  return <ServicesCtx.Provider value={s}>{children}</ServicesCtx.Provider>;
}

/* ───────────── Autenticazione (Supabase opzionale) ───────────── */
interface AuthState {
  enabled: boolean;
  user: User | null;
  loading: boolean;
  signUp: (email: string, password: string, name?: string) => Promise<{ needsConfirm: boolean }>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  oauth: (provider: "google" | "apple") => Promise<void>;
}
const AuthCtx = createContext<AuthState>({
  enabled: false, user: null, loading: false,
  signUp: async () => ({ needsConfirm: false }), signIn: async () => {}, signOut: async () => {},
  resetPassword: async () => {}, updatePassword: async () => {}, oauth: async () => {},
});
export const useAuth = () => useContext(AuthCtx);

function AuthProvider({ children }: { children: React.ReactNode }) {
  const sb = useMemo(() => getSupabase(), []);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(sb));

  useEffect(() => {
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [sb]);

  const need = () => { if (!sb) throw new Error("Autenticazione non configurata"); return sb; };
  const origin = () => (typeof location !== "undefined" ? location.origin : "");
  const value: AuthState = {
    enabled: Boolean(sb), user: session?.user ?? null, loading,
    async signUp(email, password, name) {
      const { data, error } = await need().auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: `${origin()}${BASE}/` } });
      if (error) throw error;
      return { needsConfirm: !data.session };
    },
    async signIn(email, password) { const { error } = await need().auth.signInWithPassword({ email, password }); if (error) throw error; },
    async signOut() { await need().auth.signOut(); },
    async resetPassword(email) { const { error } = await need().auth.resetPasswordForEmail(email, { redirectTo: `${origin()}${BASE}/reset-password` }); if (error) throw error; },
    async updatePassword(password) { const { error } = await need().auth.updateUser({ password }); if (error) throw error; },
    async oauth(provider) { const { error } = await need().auth.signInWithOAuth({ provider, options: { redirectTo: `${origin()}${BASE}/` } }); if (error) throw error; },
  };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

/* ───────────── Viaggi (locale + sincronizzazione Supabase) ───────────── */
interface TripsState {
  trips: Trip[];
  ready: boolean;
  syncing: boolean;
  getTrip: (id: string) => Trip | undefined;
  add: (t: Trip) => void;
  /** Aggiorna un viaggio applicando una funzione pura (vedi lib/tripOps). */
  update: (id: string, fn: (t: Trip) => Trip) => void;
  remove: (id: string) => void;
  duplicate: (id: string) => Trip | undefined;
}
const TripsCtx = createContext<TripsState | null>(null);
export function useTrips() {
  const c = useContext(TripsCtx);
  if (!c) throw new Error("useTrips fuori dal provider");
  return c;
}

function TripsProvider({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading, enabled } = useAuth();
  const toast = useToast();
  const sb = useMemo(() => getSupabase(), []);
  const owner = user?.id ?? "guest";
  const [trips, setTrips] = useState<Trip[]>([]);
  const [ready, setReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const loadedOwner = useRef<string | null>(null);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const tripsRef = useRef(trips);
  tripsRef.current = trips;

  const pushRemote = useCallback(async (t: Trip) => {
    if (!sb || !user) return;
    setSyncing(true);
    const { error } = await sb.from("trips").upsert({
      id: t.id, user_id: user.id, name: t.name, start_date: t.startDate, end_date: t.endDate, data: t, updated_at: t.updatedAt,
    });
    setSyncing(false);
    if (error) toast("Sincronizzazione non riuscita: i dati restano salvati sul dispositivo", "error");
  }, [sb, user, toast]);

  // caricamento iniziale e al cambio account
  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    (async () => {
      const local = loadLocalTrips(owner);
      setTrips(local);
      if (!(sb && user)) { loadedOwner.current = owner; setReady(true); return; }
      setSyncing(true);
      const { data, error } = await sb.from("trips").select("data, updated_at").eq("user_id", user.id);
      if (cancelled) return;
      setSyncing(false);
      if (error) { toast("Impossibile leggere i viaggi dall'account: uso la copia locale", "error"); loadedOwner.current = owner; setReady(true); return; }
      const merged = new Map<string, Trip>();
      for (const t of local) merged.set(t.id, t);
      for (const r of data ?? []) {
        const t = r.data as Trip;
        const cur = merged.get(t.id);
        if (!cur || cur.updatedAt <= t.updatedAt) merged.set(t.id, t);
      }
      // i viaggi creati da ospite vengono trasferiti all'account al primo accesso
      const guest = loadLocalTrips("guest");
      if (guest.length) {
        for (const g of guest) if (!merged.has(g.id)) { merged.set(g.id, g); void pushRemote(g); }
        clearLocalTrips("guest");
        toast(`${guest.length} viaggio/i salvati sul dispositivo sono stati collegati al tuo account`, "ok");
      }
      for (const t of merged.values()) { const r = (data ?? []).find((x) => (x.data as Trip).id === t.id); if (!r || (r.data as Trip).updatedAt < t.updatedAt) void pushRemote(t); }
      const list = [...merged.values()];
      setTrips(list);
      loadedOwner.current = owner;
      setReady(true);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, authLoading, sb]);

  // persistenza locale (sempre, anche per l'uso offline)
  useEffect(() => {
    if (ready && loadedOwner.current === owner) {
      if (!saveLocalTrips(owner, trips)) toast("Spazio del dispositivo esaurito: alcuni dati potrebbero non essere salvati", "error");
    }
  }, [trips, ready, owner, toast]);

  const schedulePush = useCallback((id: string) => {
    if (!sb || !user) return;
    clearTimeout(timers.current[id]);
    timers.current[id] = setTimeout(() => {
      const t = tripsRef.current.find((x) => x.id === id);
      if (t) void pushRemote(t);
    }, 900);
  }, [sb, user, pushRemote]);

  const value = useMemo<TripsState>(() => ({
    trips, ready, syncing,
    getTrip: (id) => trips.find((t) => t.id === id),
    add: (t) => { setTrips((s) => [t, ...s]); setTimeout(() => schedulePush(t.id), 0); },
    update: (id, fn) => {
      setTrips((s) => s.map((t) => (t.id === id ? { ...fn(t), updatedAt: new Date().toISOString() } : t)));
      schedulePush(id);
    },
    remove: (id) => {
      setTrips((s) => s.filter((t) => t.id !== id));
      if (sb && user) void sb.from("trips").delete().eq("id", id).then(({ error }) => { if (error) toast("Eliminazione remota non riuscita", "error"); });
    },
    duplicate: (id) => {
      const t = tripsRef.current.find((x) => x.id === id);
      if (!t) return;
      const copy = ops.duplicateTrip(t);
      setTrips((s) => [copy, ...s]);
      setTimeout(() => schedulePush(copy.id), 0);
      return copy;
    },
  }), [trips, ready, syncing, schedulePush, sb, user, toast]);

  void enabled;
  return <TripsCtx.Provider value={value}>{children}</TripsCtx.Provider>;
}

/* ───────────── Service worker + promemoria ───────────── */
function PwaBootstrap() {
  useEffect(() => {
    if ("serviceWorker" in navigator && location.protocol !== "file:" && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register(withBase("/sw.js"), { scope: `${BASE}/` }).catch(() => {});
    }
  }, []);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <ServicesProvider>
          <AuthProvider>
            <TripsProvider>
              <PwaBootstrap />
              {children}
            </TripsProvider>
          </AuthProvider>
        </ServicesProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
