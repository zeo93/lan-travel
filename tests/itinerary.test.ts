import { describe, expect, it } from "vitest";
import { addToBestDay, computeSchedule, distribute, orderDay, orderPath, reorganizeTrip, swapInDay } from "@/lib/itinerary";
import { eachDay } from "@/lib/dates";
import { haversine } from "@/lib/geo";
import type { Place } from "@/lib/types";

const mk = (id: string, lat: number, lon: number, extra: Partial<Place> = {}): Place => ({
  id, name: id, lat, lon, category: "monument", cost: "unknown", durationMin: 60, score: 1, source: "osm", ...extra,
});

// due "quartieri" di Roma distanti ~5 km: centro storico e Vaticano/Trastevere
const A = [mk("colosseo", 41.8902, 12.4922), mk("foro", 41.8925, 12.4853), mk("pantheon", 41.8986, 12.4769)];
const B = [mk("sanpietro", 41.9022, 12.4539), mk("castello", 41.9031, 12.4663), mk("musei", 41.9065, 12.4536, { category: "museum" })];
const places = Object.fromEntries([...A, ...B].map((p) => [p.id, p]));

describe("orderPath", () => {
  it("riduce la lunghezza rispetto a un ordine casuale", () => {
    const shuffled = [A[2], B[0], A[0], B[1], A[1], B[2]];
    const len = (l: Place[]) => l.slice(1).reduce((s, p, i) => s + haversine(l[i], p), 0);
    expect(len(orderPath(shuffled))).toBeLessThan(len(shuffled));
  });
  it("mantiene tutti gli elementi", () => {
    expect(orderPath([...A, ...B]).map((p) => p.id).sort()).toEqual(["castello", "colosseo", "foro", "musei", "pantheon", "sanpietro"]);
  });
});

describe("distribute", () => {
  const dates = eachDay("2026-12-07", "2026-12-08");
  const days = distribute(Object.keys(places), places, dates);
  it("assegna ogni luogo esattamente una volta", () => {
    const all = days.flatMap((d) => d.items).sort();
    expect(all).toEqual(Object.keys(places).sort());
  });
  it("raggruppa per vicinanza geografica (un quartiere per giorno)", () => {
    const sets = days.map((d) => new Set(d.items));
    const dayOfA = A.map((p) => sets.findIndex((s) => s.has(p.id)));
    const dayOfB = B.map((p) => sets.findIndex((s) => s.has(p.id)));
    expect(new Set(dayOfA).size).toBe(1);
    expect(new Set(dayOfB).size).toBe(1);
    expect(dayOfA[0]).not.toBe(dayOfB[0]);
  });
  it("evita i giorni di chiusura", () => {
    const closedMon = { ...places, colosseo: { ...places.colosseo, openingHours: "Tu-Su 09:00-18:00" } };
    // 2026-12-07 è lunedì
    const d = distribute(Object.keys(closedMon), closedMon, dates);
    expect(d[0].items).not.toContain("colosseo");
    expect(d[1].items).toContain("colosseo");
  });
  it("suddivide i giorni tra più città", () => {
    const rome = A, tokyo = [mk("senso", 35.7148, 139.7967), mk("meiji", 35.6764, 139.6993)];
    const pl = Object.fromEntries([...rome, ...tokyo].map((p) => [p.id, p]));
    const d = distribute(Object.keys(pl), pl, eachDay("2026-12-07", "2026-12-10"), [{ lat: 41.9, lon: 12.5 }, { lat: 35.68, lon: 139.76 }]);
    const cityOf = (id: string) => (pl[id].lon > 100 ? "T" : "R");
    for (const day of d) expect(new Set(day.items.map(cityOf)).size).toBeLessThanOrEqual(1);
  });
});

describe("orderDay (pasti)", () => {
  it("mette il pranzo a metà e la serata in fondo", () => {
    const pl = {
      ...places,
      trat: mk("trat", 41.89, 12.49, { category: "food", subtype: "amenity=restaurant" }),
      club: mk("club", 41.89, 12.49, { category: "nightlife", subtype: "amenity=nightclub" }),
    };
    const o = orderDay(["club", "trat", "colosseo", "foro", "pantheon"], pl);
    expect(o[o.length - 1]).toBe("club");
    expect(o.indexOf("trat")).toBeGreaterThan(0);
    expect(o.indexOf("trat")).toBeLessThan(o.length - 1);
  });
});

describe("computeSchedule", () => {
  it("calcola orari crescenti e segnala le chiusure", () => {
    const pl = { ...places, colosseo: { ...places.colosseo, openingHours: "Tu-Su 09:00-18:00" } };
    const s = computeSchedule({ date: "2026-12-07", items: ["colosseo", "foro"] }, pl);
    expect(s.items[0].issue).toBe("closed");
    expect(s.items[1].start).toBeGreaterThan(s.items[0].end - 1);
    expect(s.items[1].travelMin).toBeGreaterThan(0);
  });
  it("aspetta l'apertura quando si arriva prima", () => {
    const pl = { x: mk("x", 41.9, 12.5, { openingHours: "Mo-Su 11:00-18:00" }) };
    const s = computeSchedule({ date: "2026-12-07", items: ["x"] }, pl);
    expect(s.items[0].start).toBe(11 * 60);
    expect(s.items[0].issue).toBeUndefined();
  });
});

describe("modifiche incrementali", () => {
  it("addToBestDay aggiunge nel giorno geograficamente coerente", () => {
    const base = distribute(["colosseo", "foro", "sanpietro", "castello"], places, eachDay("2026-12-08", "2026-12-09"));
    const next = addToBestDay(base, "pantheon", places);
    const dayWithColosseo = next.find((d) => d.items.includes("colosseo"))!;
    expect(dayWithColosseo.items).toContain("pantheon");
  });
  it("non duplica un luogo già presente", () => {
    const base = distribute(["colosseo"], places, eachDay("2026-12-08", "2026-12-08"));
    expect(addToBestDay(base, "colosseo", places)).toBe(base);
  });
  it("swapInDay scambia le posizioni", () => {
    const r = swapInDay([{ date: "x", items: ["a", "b", "c"] }], 0, 0, 1);
    expect(r[0].items).toEqual(["b", "a", "c"]);
  });
  it("reorganizeTrip usa le città del viaggio", () => {
    const d = reorganizeTrip({ selected: ["colosseo", "foro"], places, startDate: "2026-12-08", endDate: "2026-12-09", cities: [{ name: "Roma", lat: 41.9, lon: 12.5 }] });
    expect(d.flatMap((x) => x.items).sort()).toEqual(["colosseo", "foro"]);
  });
});
