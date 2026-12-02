import { differenceInCalendarDays, format, formatDistanceToNowStrict, parseISO } from "date-fns";
import "./date-locale";
import { env } from "./env";

/** Today's date (YYYY-MM-DD) in the app timezone. */
export function todayISO(timeZone = env.timeZone, now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Parse a YYYY-MM-DD date as a local calendar date (no timezone shift). */
export function parseDateOnly(value: string) {
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

/** Days from today to a date-only value. Negative = in the past. */
export function daysUntil(dateOnly: string, today = todayISO()) {
  return differenceInCalendarDays(parseDateOnly(dateOnly), parseDateOnly(today));
}

export function isOverdue(dateOnly: string | null, status: string, today = todayISO()) {
  return Boolean(dateOnly) && status !== "done" && daysUntil(dateOnly as string, today) < 0;
}

export function dueLabel(dateOnly: string, today = todayISO()) {
  const d = daysUntil(dateOnly, today);
  if (d === 0) return "Hari ini";
  if (d === 1) return "Besok";
  if (d === -1) return "Kemarin";
  if (d < 0) return `Terlambat ${Math.abs(d)} hari`;
  if (d <= 6) return `${d} hari lagi`;
  return format(parseDateOnly(dateOnly), "d MMM");
}

export function formatDate(value: string | null | undefined, pattern = "d MMM yyyy") {
  if (!value) return "—";
  return value.length === 10 ? format(parseDateOnly(value), pattern) : format(parseISO(value), pattern);
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: env.timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parseISO(value));
}

export function timeAgo(value: string) {
  return formatDistanceToNowStrict(parseISO(value), { addSuffix: true });
}

/** Days until a timestamptz deadline, measured in calendar days in the app timezone. */
export function daysUntilTimestamp(value: string, now = new Date()) {
  return daysUntil(todayISO(env.timeZone, parseISO(value)), todayISO(env.timeZone, now));
}

/** Convert a timestamptz to the value for <input type="datetime-local"> in the app timezone. */
export function toDateTimeLocal(value: string | null | undefined) {
  if (!value) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: env.timeZone,
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(parseISO(value));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/** Interpret a datetime-local value in the app timezone and return an ISO string. */
export function fromDateTimeLocal(value: string | null | undefined, timeZone = env.timeZone): string | null {
  if (!value) return null;
  const asUtc = new Date(`${value}:00Z`);
  if (Number.isNaN(asUtc.getTime())) return null;
  // Find the offset of the timezone at that instant and correct for it.
  const tzParts = new Intl.DateTimeFormat("en-GB", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(asUtc);
  const g = (t: string) => Number(tzParts.find((p) => p.type === t)?.value ?? 0);
  const tzAsUtc = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second"));
  const offset = tzAsUtc - asUtc.getTime();
  return new Date(asUtc.getTime() - offset).toISOString();
}

export function greeting(timeZone = env.timeZone, now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(now));
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 18) return "Selamat sore";
  return "Selamat malam";
}
