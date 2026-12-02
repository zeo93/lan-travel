import { describe, expect, it } from "vitest";
import * as ops from "@/lib/tripOps";
import { tripSchema } from "@/lib/schemas";
import { decodeTrip, encodeTrip } from "@/lib/share";
import type { Place } from "@/lib/types";

const place = (id: string, lat: number, lon: number): Place => ({ id, name: id, lat, lon, category: "attraction", cost: "free", durationMin: 45, score: 1, source: "osm" });
const base = () => ops.createTrip({ name: "Roma", startDate: "2026-12-08", endDate: "2026-12-10", cities: [{ name: "Roma", lat: 41.9, lon: 12.5 }], travelers: 2, types: ["history"] });

describe("tripOps", () => {
  it("createTrip crea un giorno per data", () => expect(base().days.map((d) => d.date)).toEqual(["2026-12-08", "2026-12-09", "2026-12-10"]));
  it("addPlace salva il luogo e lo inserisce in un giorno", () => {
    const t = ops.addPlace(base(), place("a", 41.89, 12.49));
    expect(t.selected).toEqual(["a"]);
    expect(t.days.flatMap((d) => d.items)).toEqual(["a"]);
    expect(t.places.a.name).toBe("a");
  });
  it("addPlace è idempotente", () => {
    const t = ops.addPlace(base(), place("a", 41.89, 12.49));
    expect(ops.addPlace(t, place("a", 41.89, 12.49))).toBe(t);
  });
  it("removePlace conserva il luogo se è tra i preferiti", () => {
    let t = ops.addPlace(base(), place("a", 41.89, 12.49));
    t = ops.toggleFavorite(t, place("a", 41.89, 12.49));
    t = ops.removePlace(t, "a");
    expect(t.selected).toEqual([]);
    expect(t.places.a).toBeDefined();
    expect(t.days.flatMap((d) => d.items)).toEqual([]);
  });
  it("excludePlace rimuove e memorizza l'esclusione", () => {
    let t = ops.addPlace(base(), place("a", 41.89, 12.49));
    t = ops.excludePlace(t, "a");
    expect(t.excluded).toEqual(["a"]);
    expect(t.selected).toEqual([]);
    expect(ops.restorePlace(t, "a").excluded).toEqual([]);
  });
  it("moveTo sposta tra i giorni", () => {
    let t = ops.addPlace(base(), place("a", 41.89, 12.49), 0);
    t = ops.moveTo(t, "a", 2);
    expect(t.days[0].items).toEqual([]);
    expect(t.days[2].items).toEqual(["a"]);
  });
  it("editTripInfo ridimensiona i giorni senza perdere attività", () => {
    let t = ops.addPlace(base(), place("a", 41.89, 12.49), 2);
    t = ops.editTripInfo(t, { name: "Roma", startDate: "2026-12-08", endDate: "2026-12-09", cities: t.cities, travelers: 2, types: [] });
    expect(t.days).toHaveLength(2);
    expect(t.days.flatMap((d) => d.items)).toEqual(["a"]);
  });
  it("applyActions gestisce le azioni dell'AI e ignora id sconosciuti", () => {
    const pool = new Map([["b", place("b", 41.9, 12.5)], ["c", place("c", 41.91, 12.5)]]);
    let t = ops.applyActions(base(), [{ type: "add_places", ids: ["b", "c", "zzz"] }], (id) => pool.get(id));
    expect(t.selected.sort()).toEqual(["b", "c"]);
    t = ops.applyActions(t, [{ type: "move_place", id: "b", day: 1 }, { type: "exclude_places", ids: ["c"] }], () => undefined);
    expect(t.days[1].items).toContain("b");
    expect(t.selected).toEqual(["b"]);
  });
  it("duplicateTrip genera un nuovo id", () => {
    const t = base();
    const d = ops.duplicateTrip(t);
    expect(d.id).not.toBe(t.id);
    expect(d.name).toContain("copia");
  });
});

describe("tripSchema", () => {
  const ok = { name: "Test", startDate: "2026-12-08", endDate: "2026-12-10", cities: [{ name: "Roma", lat: 41.9, lon: 12.5 }], travelers: 2, types: ["food"] };
  it("accetta dati validi", () => expect(tripSchema.safeParse(ok).success).toBe(true));
  it("rifiuta fine < inizio", () => expect(tripSchema.safeParse({ ...ok, endDate: "2026-12-01" }).success).toBe(false));
  it("richiede almeno una città", () => expect(tripSchema.safeParse({ ...ok, cities: [] }).success).toBe(false));
  it("limita la durata a 30 giorni", () => expect(tripSchema.safeParse({ ...ok, endDate: "2027-02-20" }).success).toBe(false));
  it("rifiuta tipi sconosciuti", () => expect(tripSchema.safeParse({ ...ok, types: ["boh"] }).success).toBe(false));
});

describe("share link", () => {
  it("round-trip codifica/decodifica", async () => {
    const t = ops.addPlace(base(), place("a", 41.89, 12.49));
    const back = await decodeTrip(await encodeTrip(t));
    expect(back.name).toBe("Roma");
    expect(back.selected).toEqual(["a"]);
    expect(back.places.a.lat).toBe(41.89);
  });
});
