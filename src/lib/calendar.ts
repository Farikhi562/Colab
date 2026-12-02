// Calendar event model. Events are derived from existing records only.
export type CalendarEventType = "task" | "milestone" | "registration" | "submission" | "deliverable";

export interface CalendarEvent {
  id: string;
  type: CalendarEventType;
  title: string;
  /** Calendar date (YYYY-MM-DD) in the app timezone. */
  date: string;
  /** HH:mm in the app timezone for timestamp-based deadlines; null for all-day dates. */
  time: string | null;
  projectId: string;
  projectName: string;
  projectIcon: string;
  href: string;
  status: string | null;
  done: boolean;
}

export const EVENT_TYPE: Record<CalendarEventType, { label: string; chip: string; dot: string }> = {
  task: { label: "Task deadline", chip: "bg-violet-50 text-violet-800 ring-violet-200", dot: "bg-violet-500" },
  milestone: { label: "Milestone", chip: "bg-sky-50 text-sky-800 ring-sky-200", dot: "bg-sky-500" },
  registration: { label: "Registration", chip: "bg-amber-50 text-amber-900 ring-amber-200", dot: "bg-amber-500" },
  submission: { label: "Competition submission", chip: "bg-rose-50 text-rose-800 ring-rose-200", dot: "bg-rose-500" },
  deliverable: { label: "Deliverable", chip: "bg-emerald-50 text-emerald-800 ring-emerald-200", dot: "bg-emerald-500" },
};
export const EVENT_TYPE_KEYS = Object.keys(EVENT_TYPE) as CalendarEventType[];

/** "YYYY-MM" → first/last calendar day of the 6-week (Mon-start) grid. */
export function monthGrid(month: string) {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const first = new Date(Date.UTC(y, m - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(Date.UTC(y, m - 1, 1 - offset));
  const days: string[] = [];
  for (let i = 0; i < 42; i++) days.push(new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10));
  return { days, from: days[0]!, to: days[41]! };
}

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

export function isValidMonth(v: string | undefined | null): v is string {
  return Boolean(v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v));
}

export function sortEvents(a: CalendarEvent, b: CalendarEvent) {
  return a.date.localeCompare(b.date) || (a.time ?? "00:00").localeCompare(b.time ?? "00:00") || a.title.localeCompare(b.title);
}
