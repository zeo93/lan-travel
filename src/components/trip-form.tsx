"use client";
import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { TRIP_TYPES } from "@/lib/constants";
import { addDays, todayISO } from "@/lib/dates";
import { tripSchema } from "@/lib/schemas";
import type { NewTripInput } from "@/lib/tripOps";
import type { City, TripTypeId } from "@/lib/types";
import { CityPicker } from "./city-picker";
import { Button, Chip, Field, inputCls } from "./ui";

export function TripForm({ initial, submitLabel, onSubmit, min }: { initial?: Partial<NewTripInput>; submitLabel: string; onSubmit: (v: NewTripInput) => void; min?: string }) {
  const today = todayISO();
  const [name, setName] = useState(initial?.name ?? "");
  const [startDate, setStart] = useState(initial?.startDate ?? addDays(today, 14));
  const [endDate, setEnd] = useState(initial?.endDate ?? addDays(today, 17));
  const [cities, setCities] = useState<City[]>(initial?.cities ?? []);
  const [travelers, setTravelers] = useState(initial?.travelers ?? 2);
  const [budget, setBudget] = useState(initial?.budget?.toString() ?? "");
  const [types, setTypes] = useState<TripTypeId[]>(initial?.types ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = name.trim() || (cities[0] ? `Viaggio a ${cities[0].name}` : "");
    const parsed = tripSchema.safeParse({
      name: finalName, startDate, endDate, cities, travelers, types,
      budget: budget.trim() === "" ? undefined : Number(budget),
    });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const i of parsed.error.issues) errs[String(i.path[0])] ??= i.message;
      setErrors(errs);
      return;
    }
    setErrors({});
    onSubmit(parsed.data as NewTripInput);
  };

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      <Field label="Dove vuoi andare?" error={errors.cities} hint="Puoi aggiungere più città: l'itinerario dividerà i giorni tra loro.">
        <CityPicker value={cities} onChange={setCities} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Partenza" error={errors.startDate}>
          <input type="date" className={inputCls} value={startDate} min={min} onChange={(e) => { setStart(e.target.value); if (e.target.value > endDate) setEnd(e.target.value); }} />
        </Field>
        <Field label="Ritorno" error={errors.endDate}>
          <input type="date" className={inputCls} value={endDate} min={startDate} onChange={(e) => setEnd(e.target.value)} />
        </Field>
      </div>
      <Field label="Nome del viaggio" error={errors.name} hint={cities[0] && !name ? `Se lasci vuoto: “Viaggio a ${cities[0].name}”` : undefined}>
        <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. Weekend a Roma" maxLength={80} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Partecipanti" error={errors.travelers}>
          <div className="flex h-12 items-center justify-between rounded-2xl border border-line bg-surface px-1.5">
            <button type="button" aria-label="Meno persone" onClick={() => setTravelers((n) => Math.max(1, n - 1))} className="grid h-9 w-9 place-items-center rounded-xl bg-surface2 active:scale-90"><Minus size={16} /></button>
            <span className="font-bold tabular-nums" aria-live="polite">{travelers}</span>
            <button type="button" aria-label="Più persone" onClick={() => setTravelers((n) => Math.min(50, n + 1))} className="grid h-9 w-9 place-items-center rounded-xl bg-surface2 active:scale-90"><Plus size={16} /></button>
          </div>
        </Field>
        <Field label="Budget totale (€)" error={errors.budget} hint="Facoltativo">
          <input inputMode="numeric" type="number" min={0} className={inputCls} value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="Es. 800" />
        </Field>
      </div>
      <Field label="Che viaggio sarà?" hint="Scegli quante categorie vuoi: useremo le tue preferenze per proporti i luoghi.">
        <div className="flex flex-wrap gap-2">
          {TRIP_TYPES.map((t) => (
            <Chip key={t.id} active={types.includes(t.id)} onClick={() => setTypes((s) => (s.includes(t.id) ? s.filter((x) => x !== t.id) : [...s, t.id]))}>
              <span aria-hidden>{t.emoji}</span>{t.label}
            </Chip>
          ))}
        </div>
      </Field>
      <Button type="submit" size="lg" className="w-full">{submitLabel}</Button>
    </form>
  );
}
