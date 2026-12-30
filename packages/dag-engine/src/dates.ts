/** Calendar-day arithmetic on ISO dates (YYYY-MM-DD), DST-safe because everything is UTC day numbers. */

const MS_PER_DAY = 86_400_000;

export function toDay(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) throw new Error(`Invalid ISO date: ${iso}`);
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const day = Math.round(t / MS_PER_DAY);
  if (fromDay(day) !== iso) throw new Error(`Invalid calendar date: ${iso}`);
  return day;
}

export function fromDay(day: number): string {
  const d = new Date(Math.round(day) * MS_PER_DAY);
  const y = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, "0");
  const da = String(d.getUTCDate()).padStart(2, "0");
  return `${String(y).padStart(4, "0")}-${mo}-${da}`;
}

export function addDays(iso: string, days: number): string {
  return fromDay(toDay(iso) + Math.round(days));
}

export function diffDays(a: string, b: string): number {
  return toDay(a) - toDay(b);
}

export function todayIso(now: Date = new Date()): string {
  return fromDay(Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / MS_PER_DAY));
}

export function formatHuman(iso: string, locale = "en"): string {
  const d = new Date(toDay(iso) * MS_PER_DAY);
  try {
    return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
  } catch {
    return iso;
  }
}
