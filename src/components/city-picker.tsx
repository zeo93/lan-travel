"use client";
import { useEffect, useRef, useState } from "react";
import { MapPin, Search, X } from "lucide-react";
import { api, ApiError, qs } from "@/lib/api";
import type { City } from "@/lib/types";
import { inputCls, Spinner } from "./ui";

export function CityPicker({ value, onChange, max = 5, placeholder = "Cerca una città (es. Roma, Lisbona, Kyoto)" }: { value: City[]; onChange: (c: City[]) => void; max?: number; placeholder?: string }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<City[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); setErr(null); return; }
    const my = ++seq.current;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const r = await api<{ results: City[] }>(`/api/geocode?${qs({ q: q.trim() })}`);
        if (my === seq.current) { setResults(r.results); setErr(null); }
      } catch (e) { if (my === seq.current) setErr(e instanceof ApiError ? e.message : "Ricerca non riuscita"); }
      finally { if (my === seq.current) setLoading(false); }
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const add = (c: City) => {
    if (!value.some((v) => Math.abs(v.lat - c.lat) < 0.01 && Math.abs(v.lon - c.lon) < 0.01)) onChange([...value, c].slice(0, max));
    setQ(""); setResults([]); setOpen(false);
  };

  return (
    <div>
      {value.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {value.map((c, i) => (
            <span key={`${c.lat}${c.lon}`} className="inline-flex items-center gap-1.5 rounded-full bg-brandsoft py-1.5 pl-3 pr-1.5 text-sm font-semibold text-brand">
              <MapPin size={14} />{c.name}{c.country ? `, ${c.country}` : ""}
              <button type="button" aria-label={`Rimuovi ${c.name}`} onClick={() => onChange(value.filter((_, j) => j !== i))} className="grid h-6 w-6 place-items-center rounded-full hover:bg-brand/15"><X size={14} /></button>
            </span>
          ))}
        </div>
      )}
      {value.length < max && (
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input className={`${inputCls} pl-11`} value={q} placeholder={value.length ? "Aggiungi un'altra città" : placeholder}
            onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} autoComplete="off" aria-label="Cerca città" />
          {loading && <Spinner className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2" />}
          {open && q.trim().length >= 2 && (
            <ul className="anim-fade absolute z-20 mt-2 max-h-72 w-full overflow-auto rounded-2xl border border-line bg-surface p-1 shadow-card">
              {err && <li className="p-3 text-sm text-danger">{err}</li>}
              {!err && !loading && !results.length && <li className="p-3 text-sm text-muted">Nessuna città trovata</li>}
              {results.map((c) => (
                <li key={`${c.lat}${c.lon}`}>
                  <button type="button" onClick={() => add(c)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-surface2">
                    <MapPin size={18} className="shrink-0 text-brand" />
                    <span><b>{c.name}</b><span className="block text-xs text-muted">{[c.admin, c.country].filter(Boolean).join(", ")}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
