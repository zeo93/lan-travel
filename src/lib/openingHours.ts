import { weekdayIndex } from "./dates";

/**
 * Parser minimale del formato OSM `opening_hours` (sottoinsieme molto comune):
 *   "Mo-Fr 09:00-18:00; Sa 10:00-14:00; Su off", "24/7", "Tu-Su 09:00-13:00,15:00-19:00"
 * Se la stringa usa costrutti non supportati (festivi, mesi, "sunrise"...) restituisce `unknown`
 * invece di indovinare: non inventiamo orari.
 */
export type OpenStatus =
  | { kind: "open"; intervals: [number, number][] } // minuti dalla mezzanotte
  | { kind: "closed" }
  | { kind: "unknown" };

const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function expandDays(spec: string): number[] | null {
  const out = new Set<number>();
  for (const part of spec.split(",")) {
    const p = part.trim();
    if (!p) continue;
    const m = p.match(/^([A-Z][a-z])(?:-([A-Z][a-z]))?$/);
    if (!m) return null;
    const a = DAYS.indexOf(m[1]);
    const b = m[2] ? DAYS.indexOf(m[2]) : a;
    if (a < 0 || b < 0) return null;
    for (let i = a; ; i = (i + 1) % 7) {
      out.add(i);
      if (i === b) break;
    }
  }
  return out.size ? [...out] : null;
}

const toMin = (h: string) => {
  const [hh, mm] = h.split(":").map(Number);
  return hh * 60 + mm;
};

export function openStatusFor(hours: string | undefined, isoDate: string): OpenStatus {
  if (!hours) return { kind: "unknown" };
  const h = hours.trim();
  if (h === "24/7") return { kind: "open", intervals: [[0, 1440]] };
  if (/(PH|SH|sunrise|sunset|week|\d{4}|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\[)/.test(h)) return { kind: "unknown" };
  const wd = weekdayIndex(isoDate);
  let matched = false;
  let intervals: [number, number][] = [];
  let explicitOff = false;
  for (const rule of h.split(";")) {
    const r = rule.trim();
    if (!r) continue;
    const m = r.match(/^([A-Za-z,\- ]+?)?\s*((?:\d{1,2}:\d{2}-\d{1,2}:\d{2}(?:\s*,\s*)?)+|off|closed)$/);
    if (!m) return { kind: "unknown" };
    const days = m[1] ? expandDays(m[1].replace(/\s+/g, "")) : [0, 1, 2, 3, 4, 5, 6];
    if (!days) return { kind: "unknown" };
    if (!days.includes(wd)) continue;
    matched = true;
    if (/^(off|closed)$/.test(m[2])) {
      explicitOff = true;
      intervals = [];
    } else {
      explicitOff = false;
      intervals = m[2].split(",").map((s) => {
        const [a, b] = s.trim().split("-");
        const end = toMin(b);
        return [toMin(a), end === 0 ? 1440 : end] as [number, number];
      });
    }
  }
  if (!matched || explicitOff) return { kind: "closed" };
  return { kind: "open", intervals };
}

export function describeHours(hours: string | undefined): string | undefined {
  if (!hours) return undefined;
  return hours
    .replace(/Mo/g, "Lun").replace(/Tu/g, "Mar").replace(/We/g, "Mer").replace(/Th/g, "Gio")
    .replace(/Fr/g, "Ven").replace(/Sa/g, "Sab").replace(/Su/g, "Dom")
    .replace(/\boff\b/g, "chiuso").replace(/PH/g, "festivi").replace(/;/g, " · ");
}

/** Verifica se un intervallo [start, start+dur] rientra negli orari del giorno. */
export function fitsOpening(status: OpenStatus, startMin: number, durMin: number): boolean | null {
  if (status.kind === "unknown") return null;
  if (status.kind === "closed") return false;
  return status.intervals.some(([a, b]) => startMin >= a - 5 && startMin + Math.min(durMin, 30) <= b);
}

/** Primo orario utile (>= from) in cui il luogo è aperto, oppure null. */
export function nextOpenTime(status: OpenStatus, from: number): number | null {
  if (status.kind !== "open") return null;
  for (const [a, b] of status.intervals.sort((x, y) => x[0] - y[0])) {
    if (from <= a) return a;
    if (from < b - 20) return from;
  }
  return null;
}
