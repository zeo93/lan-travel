/** Utility date: lavorano su stringhe ISO yyyy-mm-dd, in UTC per evitare problemi di fuso orario. */
export const toISO = (d: Date) => d.toISOString().slice(0, 10);
export const parseISO = (s: string) => new Date(`${s}T00:00:00Z`);

export function addDays(iso: string, n: number): string {
  const d = parseISO(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toISO(d);
}

export function daysBetween(start: string, end: string): number {
  return Math.round((parseISO(end).getTime() - parseISO(start).getTime()) / 86400000) + 1;
}

export function eachDay(start: string, end: string): string[] {
  const n = Math.max(1, daysBetween(start, end));
  return Array.from({ length: n }, (_, i) => addDays(start, i));
}

export const todayISO = () => toISO(new Date());

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) {
  return new Intl.DateTimeFormat("it-IT", { ...opts, timeZone: "UTC" }).format(parseISO(iso));
}

export function formatRange(start: string, end: string) {
  const y = parseISO(end).getUTCFullYear();
  return `${formatDate(start)} – ${formatDate(end)} ${y}`;
}

/** 0 = lunedì … 6 = domenica */
export function weekdayIndex(iso: string): number {
  return (parseISO(iso).getUTCDay() + 6) % 7;
}

export function tripStatus(start: string, end: string): "upcoming" | "ongoing" | "past" {
  const t = todayISO();
  if (end < t) return "past";
  if (start > t) return "upcoming";
  return "ongoing";
}

export function daysUntil(iso: string): number {
  return Math.round((parseISO(iso).getTime() - parseISO(todayISO()).getTime()) / 86400000);
}

/** Stagione meteorologica in base a data ed emisfero. */
export function seasonOf(iso: string, lat: number): "primavera" | "estate" | "autunno" | "inverno" {
  const m = parseISO(iso).getUTCMonth() + 1;
  let s: "primavera" | "estate" | "autunno" | "inverno";
  if (m >= 3 && m <= 5) s = "primavera";
  else if (m >= 6 && m <= 8) s = "estate";
  else if (m >= 9 && m <= 11) s = "autunno";
  else s = "inverno";
  if (lat < 0) {
    const flip = { primavera: "autunno", estate: "inverno", autunno: "primavera", inverno: "estate" } as const;
    return flip[s];
  }
  return s;
}
