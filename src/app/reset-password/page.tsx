"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth, useToast } from "@/components/providers";
import { Button, Field, Notice, inputCls } from "@/components/ui";

export default function ResetPage() {
  const { updatePassword, user, loading, enabled } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <h1 className="text-3xl font-extrabold">Nuova password</h1>
      {!enabled ? <Notice>Autenticazione non configurata.</Notice> : loading ? null : !user ? (
        <Notice>Il link non è valido o è scaduto. Richiedine uno nuovo dalla pagina di accesso.</Notice>
      ) : (
        <form className="mt-5 space-y-4" onSubmit={async (e) => {
          e.preventDefault();
          if (pw.length < 6) return setErr("Almeno 6 caratteri");
          setBusy(true);
          try { await updatePassword(pw); toast("Password aggiornata", "ok"); router.push("/"); } catch (x) { setErr(x instanceof Error ? x.message : "Errore"); } finally { setBusy(false); }
        }}>
          <Field label="Nuova password" error={err ?? undefined}><input type="password" className={inputCls} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
          <Button type="submit" size="lg" className="w-full" loading={busy}>Salva password</Button>
        </form>
      )}
    </div>
  );
}
