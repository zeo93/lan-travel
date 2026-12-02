import { centroid, haversine, travelMinutes, type LL } from "./geo";
import { eachDay } from "./dates";
import { fitsOpening, nextOpenTime, openStatusFor } from "./openingHours";
import type { DayPlan, Place, Trip } from "./types";

/**
 * Motore di pianificazione dell'itinerario.
 * Tutto è deterministico e puro (testabile): nessuna chiamata di rete.
 */

export type Kind = "sight" | "meal" | "night";
export const kindOf = (p: Place): Kind =>
  p.category === "nightlife" ? "night" : p.category === "food" ? "meal" : "sight";

const DAY_START = 9 * 60 + 30;
const SIGHT_CAP_MIN = 6.5 * 60; // visite per giornata
const LUNCH_AT = 13 * 60;

type Pts = Record<string, Place>;
const pos = (p: Place): LL => ({ lat: p.lat, lon: p.lon });
const dist = (a: Place, b: Place) => haversine(pos(a), pos(b));

/* ───────────── ordinamento di un percorso (NN + 2-opt, percorso aperto) ───────────── */

export function orderPath(items: Place[]): Place[] {
  if (items.length <= 2) return [...items];
  const c = centroid(items.map(pos));
  // si parte dal punto più lontano dal baricentro (un estremo del giro)
  let start = items[0];
  let best = -1;
  for (const p of items) {
    const d = haversine(pos(p), c);
    if (d > best) { best = d; start = p; }
  }
  const left = items.filter((p) => p !== start);
  const path = [start];
  while (left.length) {
    const last = path[path.length - 1];
    let bi = 0;
    for (let i = 1; i < left.length; i++) if (dist(last, left[i]) < dist(last, left[bi])) bi = i;
    path.push(left.splice(bi, 1)[0]);
  }
  // 2-opt
  let improved = true;
  let guard = 0;
  while (improved && guard++ < 60) {
    improved = false;
    for (let i = 1; i < path.length - 1; i++) {
      for (let j = i + 1; j < path.length; j++) {
        const a = path[i - 1], b = path[i], c2 = path[j], d = path[j + 1];
        const before = dist(a, b) + (d ? dist(c2, d) : 0);
        const after = dist(a, c2) + (d ? dist(b, d) : 0);
        if (after + 1 < before) {
          path.splice(i, j - i + 1, ...path.slice(i, j + 1).reverse());
          improved = true;
        }
      }
    }
  }
  return path;
}

/** Ordina una giornata: visite in sequenza ottimizzata, pranzo a metà, cena/serata in fondo. */
export function orderDay(ids: string[], places: Pts): string[] {
  const all = ids.map((i) => places[i]).filter(Boolean);
  const sights = orderPath(all.filter((p) => kindOf(p) === "sight"));
  const meals = all.filter((p) => kindOf(p) === "meal").sort((a, b) => mealRank(a) - mealRank(b));
  const night = all.filter((p) => kindOf(p) === "night");

  const out: Place[] = [];
  // indice di inserimento del pranzo: quando le visite raggiungono ~13:00
  let t = DAY_START, lunchIdx = sights.length;
  for (let i = 0; i < sights.length; i++) {
    if (t >= LUNCH_AT - 20) { lunchIdx = i; break; }
    t += sights[i].durationMin + 15;
  }
  const lunch = meals.length
    ? [...meals].sort((a, b) => {
        const ref = sights[Math.max(0, Math.min(lunchIdx, sights.length) - 1)];
        return ref ? dist(a, ref) - dist(b, ref) : 0;
      })[0]
    : undefined;
  const rest = meals.filter((m) => m !== lunch);
  sights.forEach((s, i) => {
    if (lunch && i === lunchIdx) out.push(lunch);
    out.push(s);
  });
  if (lunch && lunchIdx >= sights.length) out.push(lunch);
  out.push(...rest, ...night);
  return out.map((p) => p.id);
}

const mealRank = (p: Place) => (/restaurant/.test(p.subtype ?? "") ? 0 : /cafe|ice_cream/.test(p.subtype ?? "") ? 2 : 1);

/* ───────────── distribuzione sui giorni ───────────── */

function kmeans(items: Place[], k: number): Place[][] {
  if (k <= 1) return [items];
  // init farthest-point
  const centers: LL[] = [pos(items[0])];
  while (centers.length < k) {
    let far = items[0], fd = -1;
    for (const p of items) {
      const d = Math.min(...centers.map((c) => haversine(pos(p), c)));
      if (d > fd) { fd = d; far = p; }
    }
    centers.push(pos(far));
  }
  let groups: Place[][] = [];
  for (let it = 0; it < 25; it++) {
    groups = Array.from({ length: k }, () => []);
    for (const p of items) {
      let bi = 0, bd = Infinity;
      centers.forEach((c, i) => { const d = haversine(pos(p), c); if (d < bd) { bd = d; bi = i; } });
      groups[bi].push(p);
    }
    let moved = false;
    groups.forEach((g, i) => {
      if (!g.length) return;
      const c = centroid(g.map(pos));
      if (haversine(c, centers[i]) > 5) moved = true;
      centers[i] = c;
    });
    if (!moved) break;
  }
  // bilanciamento del carico: sposta gli elementi periferici dalle giornate sovraccariche
  const load = (g: Place[]) => g.reduce((s, p) => s + p.durationMin, 0);
  for (let guard = 0; guard < 80; guard++) {
    const heavy = groups.reduce((bi, g, i) => (load(g) > load(groups[bi]) ? i : bi), 0);
    const light = groups.reduce((bi, g, i) => (load(g) < load(groups[bi]) ? i : bi), 0);
    if (load(groups[heavy]) <= SIGHT_CAP_MIN || load(groups[heavy]) - load(groups[light]) < 60 || groups[heavy].length < 2) break;
    const cl = centroid(groups[light].length ? groups[light].map(pos) : [centers[light]]);
    let bi = 0;
    groups[heavy].forEach((p, i) => { if (haversine(pos(p), cl) < haversine(pos(groups[heavy][bi]), cl)) bi = i; });
    groups[light].push(groups[heavy].splice(bi, 1)[0]);
  }
  return groups;
}

function closedPenalty(group: Place[], date: string): number {
  return group.filter((p) => openStatusFor(p.openingHours, date).kind === "closed").length;
}

/**
 * Distribuisce i luoghi selezionati sui giorni del viaggio.
 * Considera: vicinanza geografica, durata delle visite, giorni di chiusura, città multiple.
 */
export function distribute(selected: string[], places: Pts, dates: string[], cities: LL[] = []): DayPlan[] {
  const days: DayPlan[] = dates.map((date) => ({ date, items: [] }));
  const pl = selected.map((i) => places[i]).filter(Boolean);
  if (!pl.length) return days;

  const sights = pl.filter((p) => kindOf(p) === "sight");
  const extras = pl.filter((p) => kindOf(p) !== "sight");

  // 1) assegnazione alle città (la più vicina) e ripartizione dei giorni per città
  const buckets: Place[][] = cities.length > 1 ? cities.map(() => []) : [[]];
  for (const p of sights) {
    if (buckets.length === 1) { buckets[0].push(p); continue; }
    let bi = 0, bd = Infinity;
    cities.forEach((c, i) => { const d = haversine(pos(p), c); if (d < bd) { bd = d; bi = i; } });
    buckets[bi].push(p);
  }
  const active = buckets.map((b, i) => ({ b, i })).filter((x) => x.b.length);
  let alloc: number[] = [];
  if (active.length <= 1) alloc = [dates.length];
  else {
    const w = active.map((x) => x.b.reduce((s, p) => s + p.durationMin, 0));
    const tot = w.reduce((a, b) => a + b, 0);
    alloc = w.map((x) => Math.max(1, Math.round((x / tot) * dates.length)));
    // aggiusta la somma
    while (alloc.reduce((a, b) => a + b, 0) > dates.length) alloc[alloc.indexOf(Math.max(...alloc))]--;
    while (alloc.reduce((a, b) => a + b, 0) < dates.length) alloc[w.indexOf(Math.max(...w))]++;
    alloc = alloc.map((n) => Math.max(1, n));
  }

  let cursor = 0;
  active.forEach((x, idx) => {
    const span = Math.max(1, Math.min(alloc[idx], dates.length - cursor));
    const k = Math.min(span, x.b.length);
    const groups = kmeans(x.b, k).filter((g) => g.length || k === 1);
    // gruppi → giorni liberi, preferendo i giorni dove i luoghi non sono chiusi
    const slots = Array.from({ length: span }, (_, i) => cursor + i);
    const sorted = [...groups].sort((a, b) => b.length - a.length);
    const used = new Set<number>();
    for (const g of sorted) {
      let best = -1, bp = Infinity;
      for (const s of slots) {
        if (used.has(s)) continue;
        const pen = closedPenalty(g, dates[s]);
        if (pen < bp) { bp = pen; best = s; }
      }
      if (best >= 0) { used.add(best); days[best].items.push(...g.map((p) => p.id)); }
    }
    cursor += span;
  });

  // 2) cibo e serate: nel giorno geograficamente più vicino (con meno carico)
  for (const p of extras) {
    let bi = 0, bs = Infinity;
    days.forEach((d, i) => {
      const dp = d.items.map((id) => places[id]).filter(Boolean);
      const c = dp.length ? centroid(dp.map(pos)) : null;
      const sameKind = dp.filter((q) => kindOf(q) === kindOf(p)).length;
      const closed = openStatusFor(p.openingHours, d.date).kind === "closed" ? 1e7 : 0;
      const s = (c ? haversine(pos(p), c) : 4000) + sameKind * 1500 + closed;
      if (s < bs) { bs = s; bi = i; }
    });
    days[bi].items.push(p.id);
  }

  return days.map((d) => ({ ...d, items: orderDay(d.items, places) }));
}

/** Inserimento incrementale di un luogo nel giorno più adatto, senza riorganizzare il resto. */
export function addToBestDay(days: DayPlan[], placeId: string, places: Pts, preferred?: number): DayPlan[] {
  const p = places[placeId];
  if (!p || !days.length) return days;
  if (days.some((d) => d.items.includes(placeId))) return days;

  let target = preferred ?? -1;
  if (target < 0 || target >= days.length) {
    let bs = Infinity;
    days.forEach((d, i) => {
      const dp = d.items.map((id) => places[id]).filter(Boolean);
      const c = dp.length ? centroid(dp.map(pos)) : null;
      const load = dp.filter((q) => kindOf(q) === "sight").reduce((s, q) => s + q.durationMin, 0);
      const closed = openStatusFor(p.openingHours, d.date).kind === "closed" ? 1e7 : 0;
      const over = load + p.durationMin > SIGHT_CAP_MIN ? 5000 : 0;
      const s = (c ? haversine(pos(p), c) : 3000) + load * 3 + over + closed;
      if (s < bs) { bs = s; target = i; }
    });
  }
  return days.map((d, i) => {
    if (i !== target) return d;
    const k = kindOf(p);
    const cur = d.items.map((id) => places[id]).filter(Boolean);
    if (k === "night") return { ...d, items: [...d.items, placeId] };
    if (k === "meal") return { ...d, items: orderDay([...d.items, placeId], places) };
    // sight: inserimento a costo minimo tra le visite, prima dei pasti serali
    const sightsOnly = cur.filter((q) => kindOf(q) === "sight");
    if (!sightsOnly.length) return { ...d, items: orderDay([...d.items, placeId], places) };
    let bi = cur.length, bc = Infinity;
    for (let at = 0; at <= cur.length; at++) {
      const a = cur[at - 1], b = cur[at];
      const cost = (a ? dist(a, p) : 0) + (b ? dist(p, b) : 0) - (a && b ? dist(a, b) : 0);
      if (cost < bc) { bc = cost; bi = at; }
    }
    const items = [...d.items];
    items.splice(bi, 0, placeId);
    return { ...d, items };
  });
}

export function removeFromDays(days: DayPlan[], ids: string[]): DayPlan[] {
  const s = new Set(ids);
  return days.map((d) => ({ ...d, items: d.items.filter((i) => !s.has(i)) }));
}

export function movePlace(days: DayPlan[], id: string, toDay: number, position?: number): DayPlan[] {
  if (toDay < 0 || toDay >= days.length) return days;
  const cleaned = removeFromDays(days, [id]);
  return cleaned.map((d, i) => {
    if (i !== toDay) return d;
    const items = [...d.items];
    items.splice(position === undefined ? items.length : Math.max(0, Math.min(position, items.length)), 0, id);
    return { ...d, items };
  });
}

export function swapInDay(days: DayPlan[], dayIdx: number, from: number, to: number): DayPlan[] {
  return days.map((d, i) => {
    if (i !== dayIdx || to < 0 || to >= d.items.length) return d;
    const items = [...d.items];
    const [x] = items.splice(from, 1);
    items.splice(to, 0, x);
    return { ...d, items };
  });
}

/** Riallinea i giorni quando cambiano le date del viaggio, preservando ciò che si può. */
export function resizeDays(days: DayPlan[], start: string, end: string): DayPlan[] {
  const dates = eachDay(start, end);
  const next: DayPlan[] = dates.map((date, i) => ({ date, items: days[i]?.items ?? [] }));
  const overflow = days.slice(dates.length).flatMap((d) => d.items);
  if (overflow.length) next[next.length - 1].items.push(...overflow);
  return next;
}

/* ───────────── calcolo orari ───────────── */

export interface ScheduledItem {
  id: string;
  start: number; // minuti dalla mezzanotte
  end: number;
  travelMin: number; // spostamento dal punto precedente
  travelM: number; // distanza dal punto precedente (m, linea d'aria × 1.3)
  waitMin: number; // attesa / tempo libero prima dell'attività
  issue?: "closed" | "outside-hours" | "late";
}

export interface DaySchedule {
  items: ScheduledItem[];
  totalTravelMin: number;
  totalVisitMin: number;
  endsAt: number;
  overloaded: boolean;
}

export function computeSchedule(
  day: DayPlan,
  places: Pts,
  mode: "foot" | "bike" | "car" = "foot",
  legs?: Record<string, { min: number; m: number }>, // override da percorsi reali: chiave "from>to"
): DaySchedule {
  const out: ScheduledItem[] = [];
  let t = DAY_START;
  let prev: Place | undefined;
  let totalTravel = 0, totalVisit = 0;
  let lunchDone = false;

  for (const id of day.items) {
    const p = places[id];
    if (!p) continue;
    const real = prev && legs?.[`${prev.id}>${p.id}`];
    const travel = prev ? (real ? Math.round(real.min) : travelMinutes(pos(prev), pos(p), mode)) : 0;
    const travelM = prev ? (real ? real.m : Math.round(dist(prev, p) * 1.3)) : 0;
    const arrive = t + travel;
    let start = arrive;
    const status = openStatusFor(p.openingHours, day.date);
    const k = kindOf(p);
    let issue: ScheduledItem["issue"];

    if (k === "meal" && /restaurant/.test(p.subtype ?? "")) {
      if (!lunchDone && arrive < 15 * 60) { start = Math.max(arrive, 12 * 60 + 30); lunchDone = true; }
      else if (arrive < 19 * 60 + 30) start = 19 * 60 + 30;
    } else if (k === "night") start = Math.max(arrive, 21 * 60);

    if (status.kind === "closed") issue = "closed";
    else if (status.kind === "open") {
      const nxt = nextOpenTime(status, start);
      if (nxt !== null && nxt > start && nxt - start < 150) start = nxt;
      if (fitsOpening(status, start, p.durationMin) === false) issue = "outside-hours";
    }
    const end = start + p.durationMin;
    if (end > 23 * 60 + 30 && k !== "night" && !issue) issue = "late";
    out.push({ id, start, end, travelMin: travel, travelM, waitMin: Math.max(0, start - arrive), issue });
    totalTravel += travel;
    totalVisit += p.durationMin;
    t = end;
    prev = p;
  }
  const sightMin = day.items.map((i) => places[i]).filter((p) => p && kindOf(p) === "sight").reduce((s, p) => s + p.durationMin, 0);
  return { items: out, totalTravelMin: totalTravel, totalVisitMin: totalVisit, endsAt: t, overloaded: sightMin > SIGHT_CAP_MIN + 30 || t > 23 * 60 + 30 };
}

export const fmtTime = (min: number) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/** Distanza totale indicativa di una giornata (m). */
export function dayDistance(day: DayPlan, places: Pts): number {
  let tot = 0;
  for (let i = 1; i < day.items.length; i++) {
    const a = places[day.items[i - 1]], b = places[day.items[i]];
    if (a && b) tot += dist(a, b) * 1.3;
  }
  return tot;
}

/** Rigenera l'intero itinerario di un viaggio dai luoghi selezionati. */
export function reorganizeTrip(trip: Pick<Trip, "selected" | "places" | "startDate" | "endDate" | "cities">): DayPlan[] {
  return distribute(trip.selected, trip.places, eachDay(trip.startDate, trip.endDate), trip.cities.map((c) => ({ lat: c.lat, lon: c.lon })));
}
