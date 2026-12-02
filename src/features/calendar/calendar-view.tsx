"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import "@/lib/date-locale";
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock, List } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { NativeSelect } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { EVENT_TYPE, EVENT_TYPE_KEYS, monthGrid, shiftMonth, type CalendarEvent, type CalendarEventType } from "@/lib/calendar";
import { cn } from "@/lib/utils";

interface CalendarViewProps {
  month: string;
  today: string;
  events: CalendarEvent[];
  projects: { id: string; name: string; icon: string }[];
  /** When set, the calendar is scoped to one project (project tab). */
  lockedProjectId?: string;
  workspaceCalendarHref?: string;
}

const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

export function CalendarView({ month, today, events, projects, lockedProjectId, workspaceCalendarHref }: CalendarViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [view, setView] = React.useState<"month" | "agenda">("month");
  const [projectId, setProjectId] = React.useState(lockedProjectId ?? "all");
  const [types, setTypes] = React.useState<Set<CalendarEventType>>(new Set(EVENT_TYPE_KEYS));
  const [selectedDay, setSelectedDay] = React.useState<string | null>(month === today.slice(0, 7) ? today : null);
  const [detail, setDetail] = React.useState<CalendarEvent | null>(null);

  const { days } = monthGrid(month);
  const visible = events.filter((e) => (projectId === "all" || e.projectId === projectId) && types.has(e.type));
  const byDay = React.useMemo(() => {
    const m = new Map<string, CalendarEvent[]>();
    for (const e of visible) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return m;
  }, [visible]);
  const inMonth = visible.filter((e) => e.date.startsWith(month));

  const go = (m: string) => {
    const sp = new URLSearchParams(params.toString());
    sp.set("m", m);
    router.push(`${pathname}?${sp.toString()}`);
  };
  const toggleType = (t: CalendarEventType) =>
    setTypes((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next.size === 0 ? new Set(EVENT_TYPE_KEYS) : next;
    });

  const monthLabel = format(parseISO(`${month}-01`), "MMMM yyyy");
  const dayEvents = selectedDay ? byDay.get(selectedDay) ?? [] : [];

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon-sm" onClick={() => go(shiftMonth(month, -1))} aria-label="Bulan sebelumnya"><ChevronLeft /></Button>
          <h2 className="min-w-[150px] text-center text-lg font-extrabold tracking-tight" aria-live="polite">{monthLabel}</h2>
          <Button variant="outline" size="icon-sm" onClick={() => go(shiftMonth(month, 1))} aria-label="Bulan berikutnya"><ChevronRight /></Button>
          <Button variant="ghost" size="sm" onClick={() => go(today.slice(0, 7))}>Hari ini</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
          {!lockedProjectId ? (
            <NativeSelect value={projectId} onChange={(e) => setProjectId(e.target.value)} className="h-9 w-auto max-w-[240px]" aria-label="Saring per proyek">
              <option value="all">Semua proyek</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.icon} {p.name}</option>)}
            </NativeSelect>
          ) : (
            workspaceCalendarHref && <Link href={workspaceCalendarHref} className="text-[13px] font-semibold text-primary hover:underline">Semua proyek →</Link>
          )}
          <Segmented
            ariaLabel="Tampilan kalender"
            value={view}
            onChange={setView}
            options={[{ value: "month", label: "Bulan" }, { value: "agenda", label: "Agenda" }]}
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Saring jenis acara">
        {EVENT_TYPE_KEYS.map((t) => (
          <button
            key={t}
            onClick={() => toggleType(t)}
            aria-pressed={types.has(t)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset transition",
              types.has(t) ? EVENT_TYPE[t].chip : "bg-card text-muted-foreground/70 ring-border line-through",
            )}
          >
            <span className={cn("size-2 rounded-full", EVENT_TYPE[t].dot, !types.has(t) && "opacity-40")} />
            {EVENT_TYPE[t].label}
          </button>
        ))}
      </div>

      {view === "month" ? (
        <>
          <div className="overflow-hidden rounded-2xl border bg-card shadow-soft">
            <div className="grid grid-cols-7 border-b bg-muted/40">
              {WEEKDAYS.map((d) => <div key={d} className="py-2 text-center text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{d}</div>)}
            </div>
            <div className="grid grid-cols-7" role="grid" aria-label={monthLabel}>
              {days.map((day) => {
                const list = byDay.get(day) ?? [];
                const outside = !day.startsWith(month);
                const isToday = day === today;
                const selected = day === selectedDay;
                return (
                  <div
                    key={day}
                    role="gridcell"
                    aria-selected={selected}
                    className={cn("min-h-[64px] border-b border-r p-1 sm:min-h-[108px] sm:p-1.5 [&:nth-child(7n)]:border-r-0", outside && "bg-muted/30", selected && "bg-primary-soft/50")}
                  >
                    <button
                      onClick={() => setSelectedDay(day)}
                      className={cn(
                        "mb-1 grid size-7 place-items-center rounded-full text-xs font-bold transition hover:bg-muted",
                        outside && "text-muted-foreground/60",
                        isToday && "bg-primary text-primary-foreground hover:bg-primary",
                      )}
                      aria-label={`${format(parseISO(day), "EEEE d MMMM")}, ${list.length} acara`}
                    >
                      {Number(day.slice(8))}
                    </button>
                    {/* Mobile: dots */}
                    <div className="flex flex-wrap gap-0.5 px-1 sm:hidden" aria-hidden>
                      {list.slice(0, 4).map((e) => <span key={e.id} className={cn("size-1.5 rounded-full", EVENT_TYPE[e.type].dot)} />)}
                    </div>
                    {/* Desktop: chips */}
                    <div className="hidden flex-col gap-0.5 sm:flex">
                      {list.slice(0, 3).map((e) => (
                        <button
                          key={e.id}
                          onClick={() => setDetail(e)}
                          title={`${EVENT_TYPE[e.type].label}: ${e.title}`}
                          className={cn("truncate rounded-md px-1.5 py-0.5 text-left text-[11px] font-semibold ring-1 ring-inset transition hover:brightness-95", EVENT_TYPE[e.type].chip, e.done && "opacity-60 line-through")}
                        >
                          {e.time && <span className="font-bold tabular-nums">{e.time} </span>}
                          {e.title}
                        </button>
                      ))}
                      {list.length > 3 && (
                        <button onClick={() => setSelectedDay(day)} className="px-1.5 text-left text-[11px] font-bold text-primary hover:underline">+{list.length - 3} lainnya</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {selectedDay && (
            <section className="rounded-2xl border bg-card p-2 shadow-soft" aria-label={`Acara pada ${selectedDay}`}>
              <h3 className="px-3 pt-2 pb-1 text-sm font-bold">{format(parseISO(selectedDay), "EEEE, d MMMM yyyy")}</h3>
              {dayEvents.length === 0 ? <p className="px-3 pb-3 text-sm text-muted-foreground">Tidak ada jadwal.</p> : <AgendaList events={dayEvents} />}
            </section>
          )}
        </>
      ) : inMonth.length === 0 ? (
        <EmptyState emoji="🗓️" title={`Tidak ada apa-apa di ${monthLabel}`} description="Tenggat tugas, milestone, deliverable, dan kompetisi muncul otomatis di sini." />
      ) : (
        <div className="flex flex-col gap-4">
          {[...new Set(inMonth.map((e) => e.date))].map((date) => (
            <section key={date} className={cn("rounded-2xl border bg-card p-2 shadow-soft", date === today && "border-primary/40")}>
              <h3 className="flex items-center gap-2 px-3 pt-2 pb-1 text-sm font-bold">
                {format(parseISO(date), "EEEE, d MMMM")}
                {date === today && <span className="rounded-full bg-primary px-2 text-[11px] text-primary-foreground">Hari ini</span>}
              </h3>
              <AgendaList events={inMonth.filter((e) => e.date === date)} />
            </section>
          ))}
        </div>
      )}

      <Dialog open={detail !== null} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="sm:max-w-md">
          {detail && (
            <>
              <DialogHeader>
                <span className={cn("mb-1 inline-flex w-fit items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-bold ring-1 ring-inset", EVENT_TYPE[detail.type].chip)}>
                  <span className={cn("size-2 rounded-full", EVENT_TYPE[detail.type].dot)} /> {EVENT_TYPE[detail.type].label}
                </span>
                <DialogTitle>{detail.title}</DialogTitle>
                <DialogDescription>{detail.projectIcon} {detail.projectName}</DialogDescription>
              </DialogHeader>
              <DialogBody>
                <dl className="grid grid-cols-[90px_1fr] gap-y-2 text-sm">
                  <dt className="text-muted-foreground">Tanggal</dt>
                  <dd className="font-semibold">{format(parseISO(detail.date), "EEEE, d MMMM yyyy")}{detail.time ? ` · ${detail.time}` : " · sepanjang hari"}</dd>
                  {detail.status && (<><dt className="text-muted-foreground">Status</dt><dd className="font-semibold capitalize">{detail.status.replace("_", " ")}{detail.done && " ✓"}</dd></>)}
                </dl>
              </DialogBody>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDetail(null)}>Tutup</Button>
                <Button asChild><Link href={detail.href}>Buka</Link></Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AgendaList({ events }: { events: CalendarEvent[] }) {
  return (
    <ul>
      {events.map((e) => (
        <li key={e.id}>
          <Link href={e.href} className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-muted/60">
            <span className={cn("h-9 w-1 shrink-0 rounded-full", EVENT_TYPE[e.type].dot)} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className={cn("flex items-center gap-1.5 truncate text-sm font-semibold", e.done && "text-muted-foreground line-through")}>
                {e.done && <Check className="size-3.5 text-emerald-600" />}
                {e.title}
              </span>
              <span className="block truncate text-xs text-muted-foreground">{EVENT_TYPE[e.type].label} · {e.projectIcon} {e.projectName}</span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-muted-foreground">
              {e.time ? <><Clock className="size-3.5" /> {e.time}</> : <><CalendarDays className="size-3.5" /> Sepanjang hari</>}
            </span>
          </Link>
        </li>
      ))}
      {events.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground"><List className="mr-1 inline size-4" />Tidak ada acara</li>}
    </ul>
  );
}
