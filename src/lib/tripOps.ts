import { addToBestDay, movePlace, removeFromDays, reorganizeTrip, resizeDays } from "./itinerary";
import { eachDay } from "./dates";
import type { AiAction, City, Place, Trip, TripTypeId } from "./types";

/** Operazioni pure su un viaggio (immutabili): facili da testare e riusabili da UI e AI. */

export const uid = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`);

export interface NewTripInput {
  name: string; startDate: string; endDate: string; cities: City[];
  travelers: number; budget?: number; types: TripTypeId[];
}

export function createTrip(i: NewTripInput): Trip {
  const now = new Date().toISOString();
  return {
    ...i, id: uid(), places: {}, favorites: [], excluded: [], selected: [],
    days: eachDay(i.startDate, i.endDate).map((date) => ({ date, items: [] })),
    createdAt: now, updatedAt: now,
  };
}

export function editTripInfo(t: Trip, i: NewTripInput): Trip {
  return { ...t, ...i, days: resizeDays(t.days, i.startDate, i.endDate), updatedAt: new Date().toISOString() };
}

export function addPlace(t: Trip, p: Place, day?: number): Trip {
  if (t.selected.includes(p.id)) return t;
  const places = { ...t.places, [p.id]: p };
  return {
    ...t, places,
    selected: [...t.selected, p.id],
    excluded: t.excluded.filter((x) => x !== p.id),
    days: addToBestDay(t.days, p.id, places, day),
  };
}

export function removePlace(t: Trip, id: string): Trip {
  const keep = t.favorites.includes(id);
  const places = { ...t.places };
  if (!keep) delete places[id];
  return { ...t, places, selected: t.selected.filter((x) => x !== id), days: removeFromDays(t.days, [id]) };
}

export function toggleFavorite(t: Trip, p: Place): Trip {
  if (t.favorites.includes(p.id)) {
    const places = { ...t.places };
    if (!t.selected.includes(p.id)) delete places[p.id];
    return { ...t, favorites: t.favorites.filter((x) => x !== p.id), places };
  }
  return { ...t, favorites: [...t.favorites, p.id], places: { ...t.places, [p.id]: p } };
}

export function excludePlace(t: Trip, id: string): Trip {
  const r = removePlace({ ...t, favorites: t.favorites.filter((x) => x !== id) }, id);
  return { ...r, excluded: r.excluded.includes(id) ? r.excluded : [...r.excluded, id] };
}

export function restorePlace(t: Trip, id: string): Trip {
  return { ...t, excluded: t.excluded.filter((x) => x !== id) };
}

export function reorganize(t: Trip): Trip {
  return { ...t, days: reorganizeTrip(t) };
}

export function moveTo(t: Trip, id: string, day: number, position?: number): Trip {
  return { ...t, days: movePlace(t.days, id, day, position) };
}

/** Applica le azioni richieste dall'assistente AI. `lookup` risolve gli id di luoghi non ancora salvati. */
export function applyActions(t: Trip, actions: AiAction[], lookup: (id: string) => Place | undefined): Trip {
  let cur = t;
  for (const a of actions) {
    switch (a.type) {
      case "add_places":
        for (const id of a.ids) { const p = cur.places[id] ?? lookup(id); if (p) cur = addPlace(cur, p, a.day); }
        break;
      case "remove_places": for (const id of a.ids) cur = removePlace(cur, id); break;
      case "exclude_places": for (const id of a.ids) cur = excludePlace(cur, id); break;
      case "move_place": if (cur.selected.includes(a.id)) cur = moveTo(cur, a.id, a.day, a.position); break;
      case "reorganize": cur = reorganize(cur); break;
    }
  }
  return { ...cur, updatedAt: new Date().toISOString() };
}

export function duplicateTrip(t: Trip): Trip {
  const now = new Date().toISOString();
  return { ...structuredClone(t), id: uid(), name: `${t.name} (copia)`, createdAt: now, updatedAt: now };
}
