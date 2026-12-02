"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin } from "lucide-react";
import { useAuth, useToast } from "@/components/providers";
import { Button, Field, Notice, Segmented, inputCls } from "@/components/ui";

export default function LoginPage() {
  const { enabled, signIn, signUp, resetPassword, oauth } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const [mode, setMode] = useState<"in" | "up" | "reset">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const msg = (e: unknown) => {
    const m = e instanceof Error ? e.message : "Errore";
    if (/invalid login/i.test(m)) return "Email o password non corrette";
    if (/already registered/i.test(m)) return "Esiste già un account con questa email";
    if (/password should/i.test(m)) return "La password deve avere almeno 6 caratteri";
    if (/email not confirmed/i.test(m)) return "Conferma prima l'email: controlla la posta";
    return m;
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setInfo(null);
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr("Inserisci un'email valida");
    if (mode !== "reset" && password.length < 6) return setErr("La password deve avere almeno 6 caratteri");
    setBusy(true);
    try {
      if (mode === "in") { await signIn(email, password); toast("Bentornato!", "ok"); router.push("/"); }
      else if (mode === "up") { const r = await signUp(email, password, name || undefined); if (r.needsConfirm) setInfo("Account creato! Ti abbiamo inviato un'email: conferma l'indirizzo per accedere."); else { toast("Account creato", "ok"); router.push("/"); } }
      else { await resetPassword(email); setInfo("Se l'indirizzo è registrato riceverai un'email con il link per reimpostare la password."); }
    } catch (x) { setErr(msg(x)); } finally { setBusy(false); }
  }

  const social = async (p: "google" | "apple") => { try { await oauth(p); } catch (x) { setErr(msg(x)); } };

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10 pt-safe">
      <Link href="/" className="mb-8 flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-brand to-brand2 text-brandfg"><MapPin size={22} /></span><span className="text-lg font-extrabold">AI Travel Planner</span></Link>
      {!enabled ? (
        <div className="space-y-4">
          <h1 className="text-3xl font-extrabold">Modalità locale</h1>
          <Notice tone="info">L&apos;accesso con account non è configurato su questo server. I tuoi viaggi vengono salvati su questo dispositivo. Per attivare registrazione, login e sincronizzazione imposta le variabili Supabase (vedi README).</Notice>
          <Link href="/"><Button className="w-full">Continua senza account</Button></Link>
        </div>
      ) : (
        <>
          <h1 className="text-3xl font-extrabold">{mode === "in" ? "Accedi" : mode === "up" ? "Crea il tuo account" : "Recupera password"}</h1>
          <p className="mb-5 mt-1 text-muted">{mode === "reset" ? "Ti invieremo un link per scegliere una nuova password." : "Sincronizza i tuoi viaggi su tutti i dispositivi."}</p>
          {mode !== "reset" && <Segmented className="mb-5" value={mode} onChange={setMode} options={[{ value: "in", label: "Accedi" }, { value: "up", label: "Registrati" }]} />}
          <form onSubmit={submit} className="space-y-4" noValidate>
            {mode === "up" && <Field label="Nome"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>}
            <Field label="Email"><input type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" /></Field>
            {mode !== "reset" && <Field label="Password"><input type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "in" ? "current-password" : "new-password"} /></Field>}
            {err && <p className="text-sm text-danger" role="alert">{err}</p>}
            {info && <Notice tone="info">{info}</Notice>}
            <Button type="submit" size="lg" className="w-full" loading={busy}>{mode === "in" ? "Accedi" : mode === "up" ? "Registrati" : "Invia link"}</Button>
          </form>
          {mode === "in" && <button onClick={() => { setMode("reset"); setErr(null); }} className="mt-3 w-full text-center text-sm font-semibold text-brand">Password dimenticata?</button>}
          {mode === "reset" && <button onClick={() => { setMode("in"); setInfo(null); }} className="mt-3 w-full text-center text-sm font-semibold text-brand">← Torna al login</button>}
          {mode !== "reset" && (
            <>
              <div className="my-6 flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />oppure<span className="h-px flex-1 bg-line" /></div>
              <div className="space-y-2">
                <Button variant="secondary" className="w-full" onClick={() => social("google")}>Continua con Google</Button>
                <Button variant="secondary" className="w-full" onClick={() => social("apple")}> Continua con Apple</Button>
              </div>
              <p className="mt-2 text-center text-xs text-muted">Google e Apple vanno abilitati nel pannello Supabase (Authentication → Providers).</p>
            </>
          )}
          <Link href="/" className="mt-6 block text-center text-sm text-muted">Continua senza account</Link>
        </>
      )}
    </div>
  );
}
