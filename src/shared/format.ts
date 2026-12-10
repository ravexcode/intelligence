/**
 * Dates and durations in the user's time zone (Intl default) and Spanish.
 * Render durations, hashes and ids in --font-mono.
 */

const LOCALE = "es";

const dateFmt = new Intl.DateTimeFormat(LOCALE, { dateStyle: "medium" });
const dateTimeFmt = new Intl.DateTimeFormat(LOCALE, { dateStyle: "medium", timeStyle: "short" });
const relFmt = new Intl.RelativeTimeFormat(LOCALE, { numeric: "auto" });

function toDate(value: string | number | Date): Date | null {
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "9 dic 2026". Empty string for null or invalid input. */
export function formatDate(value: string | number | Date | null | undefined): string {
  if (value === null || value === undefined) return "";
  const d = toDate(value);
  return d ? dateFmt.format(d) : "";
}

/** "9 dic 2026, 14:05". */
export function formatDateTime(value: string | number | Date | null | undefined): string {
  if (value === null || value === undefined) return "";
  const d = toDate(value);
  return d ? dateTimeFmt.format(d) : "";
}

/** Compact duration from milliseconds: "850 ms", "42 s", "3 min 05 s", "1 h 02 min". */
export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) return "";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec} s`;
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h} h ${String(m).padStart(2, "0")} min`;
  return `${m} min ${String(s).padStart(2, "0")} s`;
}

const UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
  ["second", 1],
];

/** "hace 5 minutos", "ayer", "dentro de 2 horas". Pair with formatDateTime in a title/time element. */
export function formatRelative(value: string | number | Date | null | undefined, now: number = Date.now()): string {
  if (value === null || value === undefined) return "";
  const d = toDate(value);
  if (!d) return "";
  const diffSec = Math.round((d.getTime() - now) / 1000);
  const abs = Math.abs(diffSec);
  if (abs < 45) return relFmt.format(0, "second");
  for (const [unit, secs] of UNITS) {
    if (abs >= secs) return relFmt.format(Math.round(diffSec / secs), unit);
  }
  return relFmt.format(diffSec, "second");
}
