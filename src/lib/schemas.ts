import { z } from "zod";

export const categoryEnum = z.enum(["attraction", "monument", "museum", "food", "nightlife", "nature", "shopping", "experience"]);
export const tripTypeEnum = z.enum(["culture", "history", "nature", "relax", "shopping", "nightlife", "food", "adventure", "romantic", "family", "local"]);

const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data non valida");
const lat = z.coerce.number().min(-90).max(90);
const lon = z.coerce.number().min(-180).max(180);

export const geocodeQuery = z.object({ q: z.string().trim().min(2).max(80), lang: z.string().length(2).default("it") });

export const placesQuery = z.object({
  lat, lon,
  radius: z.coerce.number().int().min(500).max(25000).default(6000),
  cats: z.string().optional().transform((s) => (s ? s.split(",") : undefined)).pipe(z.array(categoryEnum).min(1).optional()),
  types: z.string().optional().transform((s) => (s ? s.split(",") : [])).pipe(z.array(tripTypeEnum)),
  lang: z.string().length(2).default("it"),
});

export const weatherQuery = z.object({ lat, lon, start: iso, end: iso }).refine((v) => v.end >= v.start, "La data di fine precede l'inizio");

export const detailQuery = z.object({
  lat, lon,
  wikiLang: z.string().min(2).max(8).optional(),
  wikiTitle: z.string().max(200).optional(),
});

export const routeBody = z.object({
  points: z.array(z.object({ lat, lon })).min(2).max(25),
  mode: z.enum(["foot", "car", "bike"]),
});

export const chatBody = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(4000) })).min(1).max(30),
  context: z.object({
    name: z.string().max(120),
    startDate: iso, endDate: iso,
    cities: z.array(z.object({ name: z.string(), lat: z.number(), lon: z.number() })).max(8),
    travelers: z.number().int().min(1).max(100),
    budget: z.number().optional(),
    types: z.array(z.string()).max(11),
    days: z.array(z.object({ date: iso, items: z.array(z.object({ id: z.string(), name: z.string(), category: z.string(), start: z.string().optional() })) })).max(30),
    candidates: z.array(z.object({
      id: z.string(), name: z.string(), category: z.string(), cost: z.string().optional(),
      lat: z.number(), lon: z.number(), openingHours: z.string().optional(), durationMin: z.number().optional(),
    })).max(80),
    weather: z.array(z.object({ date: iso, tmax: z.number(), precipMm: z.number(), kind: z.string() })).max(30).optional(),
    now: z.string().optional(),
  }),
});

export const guideBody = z.object({
  name: z.string().max(200),
  category: z.string().max(40),
  city: z.string().max(100).optional(),
  month: z.number().int().min(1).max(12).optional(),
  source: z.string().max(6000),
});

export const tripSchema = z.object({
  name: z.string().trim().min(2, "Dai un nome al viaggio").max(80),
  startDate: iso,
  endDate: iso,
  cities: z.array(z.object({ name: z.string(), lat: z.number(), lon: z.number(), country: z.string().optional(), admin: z.string().optional(), timezone: z.string().optional() })).min(1, "Aggiungi almeno una città"),
  travelers: z.number().int().min(1, "Almeno 1 persona").max(50),
  budget: z.number().min(0).max(1_000_000).optional(),
  types: z.array(tripTypeEnum),
}).refine((v) => v.endDate >= v.startDate, { message: "La data di ritorno non può precedere la partenza", path: ["endDate"] })
  .refine((v) => (new Date(v.endDate).getTime() - new Date(v.startDate).getTime()) / 86400000 < 31, { message: "Massimo 30 giorni per viaggio", path: ["endDate"] });
