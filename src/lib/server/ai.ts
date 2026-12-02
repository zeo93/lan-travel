import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { searchPlaces } from "./places";
import { categoriesForTypes } from "../constants";
import type { AiAction, ChatMessage, Place } from "../types";
import type { z } from "zod";
import type { chatBody } from "../schemas";

type Ctx = z.infer<typeof chatBody>["context"];

export const aiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);
const MODEL = () => process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }));

const TOOLS: Anthropic.Tool[] = [
  {
    name: "search_places",
    description: "Cerca luoghi REALI (dati OpenStreetMap/Wikipedia) vicino a una città del viaggio o a un luogo noto. Usalo quando i candidati forniti non bastano (es. 'ristoranti vicino al Colosseo', 'posti poco conosciuti'). Restituisce id, nome e categoria.",
    input_schema: {
      type: "object",
      properties: {
        category: { type: "string", enum: ["attraction", "monument", "museum", "food", "nightlife", "nature", "shopping", "experience"] },
        near_place_id: { type: "string", description: "id di un luogo noto attorno al quale cercare (candidato o già in itinerario)" },
        city_index: { type: "integer", description: "indice (0-based) della città del viaggio, se non si usa near_place_id" },
        radius_m: { type: "integer", description: "raggio in metri (500-8000). Default 1500 con near_place_id, 6000 altrimenti" },
        hidden_only: { type: "boolean", description: "solo luoghi poco noti (senza voce enciclopedica)" },
        free_only: { type: "boolean", description: "solo luoghi gratuiti o probabilmente gratuiti" },
      },
    },
  },
  {
    name: "add_places",
    description: "Aggiunge luoghi (per id) all'itinerario dell'utente. `day` (1-based) è opzionale: se omesso il luogo va nel giorno più adatto.",
    input_schema: { type: "object", properties: { ids: { type: "array", items: { type: "string" } }, day: { type: "integer" } }, required: ["ids"] },
  },
  {
    name: "remove_places",
    description: "Rimuove luoghi dall'itinerario.",
    input_schema: { type: "object", properties: { ids: { type: "array", items: { type: "string" } } }, required: ["ids"] },
  },
  {
    name: "move_place",
    description: "Sposta un luogo già in itinerario in un altro giorno (1-based) ed eventualmente in una posizione (0-based).",
    input_schema: { type: "object", properties: { id: { type: "string" }, day: { type: "integer" }, position: { type: "integer" } }, required: ["id", "day"] },
  },
  {
    name: "reorganize",
    description: "Riorganizza automaticamente tutto l'itinerario per ridurre gli spostamenti, tenendo conto di orari e giorni di chiusura.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "exclude_places",
    description: "Esclude luoghi che all'utente non interessano (non verranno più proposti).",
    input_schema: { type: "object", properties: { ids: { type: "array", items: { type: "string" } } }, required: ["ids"] },
  },
];

function systemPrompt(c: Ctx): string {
  const days = c.days.map((d, i) => `Giorno ${i + 1} (${d.date}): ${d.items.length ? d.items.map((x) => `${x.start ? x.start + " " : ""}${x.name} [${x.id}]`).join(" → ") : "—"}`).join("\n");
  const cands = c.candidates.map((p) => `- ${p.id} | ${p.name} | ${p.category}${p.cost && p.cost !== "unknown" ? " | " + p.cost : ""}${p.durationMin ? " | ~" + p.durationMin + "min" : ""}${p.openingHours ? " | " + p.openingHours : ""}`).join("\n");
  const wx = c.weather?.length ? c.weather.map((w) => `${w.date}: max ${Math.round(w.tmax)}°C, pioggia ${w.precipMm.toFixed(1)}mm (${w.kind === "forecast" ? "previsione" : "storico anno scorso"})`).join("\n") : "non disponibile";
  return `Sei l'assistente di viaggio di "AI Travel Planner". Rispondi SEMPRE in italiano, con tono cordiale, conciso e pratico (max ~150 parole, elenchi puntati brevi).

REGOLE DI VERIDICITÀ (fondamentali):
- Non inventare orari, prezzi, indirizzi o disponibilità. Usa solo i dati dei candidati/risultati degli strumenti. Se un dato manca, dì "non disponibile" e suggerisci di verificare sul sito ufficiale.
- Proponi o aggiungi all'itinerario SOLO luoghi con un id presente nei candidati, nell'itinerario o nei risultati di search_places. Mai id inventati.
- Le durate sono stime. Il tuo parere generale (es. "evita le ore di punta") va presentato come consiglio, non come fatto verificato.
- Per modificare l'itinerario USA gli strumenti (add_places, remove_places, move_place, reorganize, exclude_places) e poi spiega in una frase cosa hai fatto. Non dire di aver modificato qualcosa senza chiamare lo strumento.
- Se piove: privilegia musei/luoghi al chiuso; se l'utente chiede gratuiti: filtra cost = free/likely-free (likely-free = dedotto dalla tipologia, non garantito).

VIAGGIO CORRENTE
Nome: ${c.name}
Date: ${c.startDate} → ${c.endDate} (oggi: ${c.now ?? "n/d"})
Città: ${c.cities.map((x, i) => `${i}: ${x.name}`).join(", ")}
Persone: ${c.travelers}${c.budget ? ` · Budget: ${c.budget}€` : ""}
Interessi: ${c.types.join(", ") || "non specificati"}

ITINERARIO ATTUALE
${days}

METEO
${wx}

CANDIDATI (id | nome | categoria | costo | durata stimata | orari OSM)
${cands || "(nessuno caricato)"}`;
}

export interface ChatResult { reply: string; actions: AiAction[]; newPlaces: Place[]; }

export async function runChat(messages: ChatMessage[], ctx: Ctx): Promise<ChatResult> {
  const actions: AiAction[] = [];
  const newPlaces: Place[] = [];
  const known = new Map<string, Place | { name: string }>();
  ctx.candidates.forEach((p) => known.set(p.id, { name: p.name }));
  ctx.days.forEach((d) => d.items.forEach((x) => known.set(x.id, { name: x.name })));
  const coords = new Map<string, { lat: number; lon: number }>();
  ctx.candidates.forEach((p) => coords.set(p.id, p));
  const nDays = ctx.days.length;

  const convo: Anthropic.MessageParam[] = messages.map((m) => ({ role: m.role, content: m.content }));
  let reply = "";

  for (let step = 0; step < 5; step++) {
    const res = await getClient().messages.create({
      model: MODEL(), max_tokens: 1200, system: systemPrompt(ctx), tools: TOOLS, messages: convo,
    });
    const text = res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("\n").trim();
    if (text) reply = text;
    const uses = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (res.stop_reason !== "tool_use" || !uses.length) break;

    convo.push({ role: "assistant", content: res.content });
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const u of uses) {
      const inp = (u.input ?? {}) as Record<string, unknown>;
      let out = "ok";
      const ids = Array.isArray(inp.ids) ? (inp.ids as unknown[]).filter((x): x is string => typeof x === "string") : [];
      const validIds = ids.filter((i) => known.has(i));
      const bad = ids.filter((i) => !known.has(i));
      const day = typeof inp.day === "number" && inp.day >= 1 && inp.day <= nDays ? inp.day - 1 : undefined;
      switch (u.name) {
        case "search_places": {
          try {
            const near = typeof inp.near_place_id === "string" ? coords.get(inp.near_place_id) : undefined;
            const city = ctx.cities[typeof inp.city_index === "number" ? inp.city_index : 0] ?? ctx.cities[0];
            const center = near ?? city;
            if (!center) { out = "Errore: nessuna città nel viaggio"; break; }
            const radius = Math.min(8000, Math.max(500, Number(inp.radius_m) || (near ? 1500 : 6000)));
            const cat = typeof inp.category === "string" ? [inp.category] : undefined;
            const r = await searchPlaces({
              lat: center.lat, lon: center.lon, radius,
              categories: (cat as never) ?? categoriesForTypes(ctx.types as never),
              types: ctx.types as never,
            });
            let list = r.places;
            if (inp.hidden_only) list = list.filter((p) => p.hidden);
            if (inp.free_only) list = list.filter((p) => p.cost === "free" || p.cost === "likely-free");
            list = list.slice(0, 12);
            list.forEach((p) => { known.set(p.id, p); coords.set(p.id, p); if (!newPlaces.some((n) => n.id === p.id)) newPlaces.push(p); });
            out = list.length
              ? list.map((p) => `${p.id} | ${p.name} | ${p.category} | costo:${p.cost}${p.openingHours ? " | " + p.openingHours : ""}${p.hidden ? " | poco noto" : ""}`).join("\n")
              : "Nessun risultato." + (r.warnings.length ? " " + r.warnings.join(" ") : "");
          } catch (e) { out = `Ricerca non disponibile: ${(e as Error).message}`; }
          break;
        }
        case "add_places": if (validIds.length) actions.push({ type: "add_places", ids: validIds, day }); out = bad.length ? `Aggiunti ${validIds.length}. Id sconosciuti ignorati: ${bad.join(", ")}` : `Aggiunti ${validIds.length} luoghi`; break;
        case "remove_places": if (validIds.length) actions.push({ type: "remove_places", ids: validIds }); out = `Rimossi ${validIds.length}`; break;
        case "exclude_places": if (validIds.length) actions.push({ type: "exclude_places", ids: validIds }); out = `Esclusi ${validIds.length}`; break;
        case "move_place":
          if (typeof inp.id === "string" && known.has(inp.id) && day !== undefined) actions.push({ type: "move_place", id: inp.id, day, position: typeof inp.position === "number" ? inp.position : undefined });
          else out = "Errore: id o giorno non validi";
          break;
        case "reorganize": actions.push({ type: "reorganize" }); out = "Itinerario riorganizzato"; break;
        default: out = "Strumento sconosciuto";
      }
      results.push({ type: "tool_result", tool_use_id: u.id, content: out });
    }
    convo.push({ role: "user", content: results });
  }
  if (!reply) reply = actions.length ? "Fatto! Ho aggiornato il tuo itinerario." : "Non sono riuscito a rispondere, riprova.";
  return { reply, actions, newPlaces };
}

/** Guida contestuale generata SOLO a partire dal testo sorgente fornito (Wikipedia). */
export async function generateGuide(input: { name: string; category: string; city?: string; month?: number; source: string }) {
  const res = await getClient().messages.create({
    model: MODEL(), max_tokens: 900,
    system: "Sei una guida turistica professionale. Scrivi in italiano. Usa ESCLUSIVAMENTE le informazioni nel testo sorgente per fatti storici e curiosità; non inventare date, prezzi o orari. I consigli pratici generici (orari di punta, abbigliamento, scarpe comode) sono ammessi ma formulali come suggerimenti. Rispondi SOLO con JSON valido.",
    messages: [{
      role: "user",
      content: `Luogo: ${input.name} (${input.category})${input.city ? `, ${input.city}` : ""}${input.month ? `. Mese di visita: ${input.month}` : ""}

TESTO SORGENTE:
"""${input.source}"""

Rispondi con questo JSON: {"intro": "2-3 frasi coinvolgenti", "curiosities": ["max 4 curiosità tratte dal testo"], "tips": ["max 4 consigli di visita"], "bestTime": "quando visitarlo, come suggerimento generale (1 frase)"}`,
    }],
  });
  const txt = res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("");
  const m = txt.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("Risposta AI non valida");
  const j = JSON.parse(m[0]) as { intro?: string; curiosities?: string[]; tips?: string[]; bestTime?: string };
  return { intro: j.intro ?? "", curiosities: j.curiosities ?? [], tips: j.tips ?? [], bestTime: j.bestTime ?? "" };
}
