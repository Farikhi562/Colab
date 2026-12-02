import "server-only";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { todayISO } from "@/lib/dates";
import type { CalendarEvent } from "@/lib/calendar";
import { sortEvents } from "@/lib/calendar";
import type { Project } from "@/lib/types";

function localDateTime(iso: string) {
  const d = new Date(iso);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: env.timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  return { date: todayISO(env.timeZone, d), time };
}

/**
 * Builds calendar events for [from, to] (YYYY-MM-DD, app timezone) from the
 * real records: tasks, milestones, project deadlines and deliverables.
 */
export async function getCalendarEvents(opts: { workspaceId: string; projects: Project[]; from: string; to: string }): Promise<CalendarEvent[]> {
  const { workspaceId, projects, from, to } = opts;
  const ids = projects.map((p) => p.id);
  if (ids.length === 0) return [];
  const byId = new Map(projects.map((p) => [p.id, p]));
  const supabase = await createClient();
  // Pad timestamp queries by a day on each side; dates are then filtered in the app timezone.
  const fromTs = new Date(`${from}T00:00:00Z`).getTime() - 86400000;
  const toTs = new Date(`${to}T23:59:59Z`).getTime() + 86400000;

  const [tasks, milestones, deliverables] = await Promise.all([
    supabase.from("tasks").select("id, title, project_id, due_date, status").in("project_id", ids).gte("due_date", from).lte("due_date", to),
    supabase.from("project_milestones").select("id, title, project_id, due_date, status").in("project_id", ids).gte("due_date", from).lte("due_date", to),
    supabase
      .from("project_deliverables")
      .select("id, title, project_id, due_at, status")
      .eq("workspace_id", workspaceId)
      .in("project_id", ids)
      .gte("due_at", new Date(fromTs).toISOString())
      .lte("due_at", new Date(toTs).toISOString()),
  ]);
  for (const r of [tasks, milestones, deliverables]) if (r.error) throw new Error(r.error.message);

  const base = (projectId: string) => `/w/${workspaceId}/projects/${projectId}`;
  const meta = (projectId: string) => {
    const p = byId.get(projectId)!;
    return { projectId, projectName: p.name, projectIcon: p.icon };
  };
  const events: CalendarEvent[] = [];

  for (const t of tasks.data ?? []) {
    events.push({ id: `task-${t.id}`, type: "task", title: t.title, date: t.due_date, time: null, ...meta(t.project_id), href: `${base(t.project_id)}/board?task=${t.id}`, status: t.status, done: t.status === "done" });
  }
  for (const m of milestones.data ?? []) {
    events.push({ id: `ms-${m.id}`, type: "milestone", title: m.title, date: m.due_date, time: null, ...meta(m.project_id), href: `${base(m.project_id)}/milestones`, status: m.status, done: m.status === "completed" });
  }
  for (const d of deliverables.data ?? []) {
    const { date, time } = localDateTime(d.due_at);
    events.push({ id: `dl-${d.id}`, type: "deliverable", title: d.title, date, time, ...meta(d.project_id), href: `${base(d.project_id)}/deliverables?d=${d.id}`, status: d.status, done: d.status === "approved" || d.status === "submitted" });
  }
  for (const p of projects) {
    for (const [type, iso] of [["registration", p.registration_deadline], ["submission", p.submission_deadline]] as const) {
      if (!iso) continue;
      const { date, time } = localDateTime(iso);
      events.push({
        id: `${type}-${p.id}`, type, title: type === "registration" ? `Registration closes: ${p.name}` : `Submission deadline: ${p.name}`,
        date, time, ...meta(p.id), href: base(p.id), status: p.status, done: p.status === "submitted" || p.status === "completed",
      });
    }
  }
  return events.filter((e) => e.date >= from && e.date <= to).sort(sortEvents);
}
