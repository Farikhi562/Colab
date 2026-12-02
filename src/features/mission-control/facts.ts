// Pure, deterministic facts and prompt context. No AI and no I/O here.
import { daysUntil, todayISO } from "@/lib/dates";
import { computeReadiness, isDeliverableOverdue, isReady } from "@/lib/deliverables";
import type { Activity, Deliverable, Milestone, Project, Task } from "@/lib/types";

export const LIMITS = { tasks: 30, deliverables: 15, milestones: 10, activities: 10, messages: 20 };
export type ContextLimits = typeof LIMITS;
/** ORBIT sends the AI twice as much project data. The plan is decided server-side. */
export const contextLimits = (plan: string): ContextLimits =>
  plan === "orbit" ? { tasks: 60, deliverables: 30, milestones: 20, activities: 20, messages: 40 } : LIMITS;

export interface TeamMember { id: string; name: string }
export interface ProjectMessage { id: string; channelId: string; senderId: string | null; body: string; createdAt: string }

export interface ProjectData {
  project: Project;
  tasks: Task[];
  deliverables: Deliverable[];
  milestones: Milestone[];
  activities: Activity[];
  messages: ProjectMessage[];
  members: TeamMember[];
}

export type RefKind = "task" | "deliverable" | "milestone" | "message" | "member";
export interface EvidenceRef { ref: string; kind: RefKind; id: string; label: string; href: string | null }

export interface Blocker { severity: "high" | "medium"; label: string; detail: string; href: string }
export interface Workload { memberId: string; name: string; open: number; overdue: number; upcoming: number; maybeOverloaded: boolean }
export interface Deadline { label: string; date: string; days: number; href: string }

export interface Facts {
  completion: number;
  totalTasks: number;
  doneTasks: number;
  openTasks: number;
  overdueTasks: number;
  readiness: { percent: number; ready: number; total: number };
  daysToSubmission: number | null;
  upcoming: Deadline[];
  changes: { text: string; at: string }[];
  blockers: Blocker[];
  workload: Workload[];
  unassignedOpen: number;
}

const projectBase = (p: Project) => `/w/${p.workspace_id}/projects/${p.id}`;
const taskHref = (p: Project, id: string) => `${projectBase(p)}/board?task=${id}`;
const deliverableHref = (p: Project, id: string) => `${projectBase(p)}/deliverables?d=${id}`;
const milestoneHref = (p: Project) => `${projectBase(p)}/milestones`;

/** Calendar date of a timestamp, in the app timezone. */
const dayOf = (timestamp: string) => todayISO(undefined, new Date(timestamp));

const clip = (value: string, max: number) => {
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

/** Open tasks first (overdue, then nearest due date, then priority); finished ones last. */
export function rankTasks(tasks: Task[], today: string): Task[] {
  const weight = { high: 0, medium: 1, low: 2 } as const;
  return [...tasks].sort(
    (a, b) =>
      Number(a.status === "done") - Number(b.status === "done") ||
      (a.due_date ? daysUntil(a.due_date, today) : 9999) - (b.due_date ? daysUntil(b.due_date, today) : 9999) ||
      weight[a.priority] - weight[b.priority],
  );
}

export function computeFacts(data: ProjectData, now = new Date()): Facts {
  const { project, tasks, deliverables, milestones, activities, members } = data;
  const today = todayISO(undefined, now);
  const open = tasks.filter((t) => t.status !== "done");
  const overdue = open.filter((t) => t.due_date && daysUntil(t.due_date, today) < 0);
  const done = tasks.length - open.length;
  const readiness = computeReadiness(deliverables, now);
  const daysToSubmission = project.submission_deadline ? daysUntil(dayOf(project.submission_deadline), today) : null;
  const nameOf = (id: string | null) => members.find((m) => m.id === id)?.name ?? "belum ada PIC";

  const blockers: Blocker[] = [];
  for (const t of rankTasks(open, today)) {
    const days = t.due_date ? daysUntil(t.due_date, today) : null;
    let detail: string | null = null;
    let severity: Blocker["severity"] = "medium";
    if (days !== null && days < 0) {
      detail = `Terlambat ${-days} hari · ${nameOf(t.assignee_id)}`;
      severity = "high";
    } else if (!t.assignee_id && t.priority === "high") {
      detail = "Prioritas tinggi tapi belum ada PIC";
      severity = "high";
    } else if (days !== null && days <= 2) {
      detail = `${days === 0 ? "Jatuh tempo hari ini" : `Jatuh tempo ${days} hari lagi`} · ${nameOf(t.assignee_id)}`;
    }
    if (detail) blockers.push({ severity, label: t.title, detail, href: taskHref(project, t.id) });
  }
  for (const d of deliverables.filter((x) => !isReady(x))) {
    const late = isDeliverableOverdue(d, now);
    if (late || (daysToSubmission !== null && daysToSubmission <= 7)) {
      blockers.push({
        severity: "high",
        label: d.title,
        detail: late ? `Deliverable terlambat · ${nameOf(d.assignee_id)}` : "Deliverable belum siap, pengumpulan sudah dekat",
        href: deliverableHref(project, d.id),
      });
    }
  }
  for (const m of milestones) {
    if (m.status !== "completed" && m.due_date && daysUntil(m.due_date, today) < 0) {
      blockers.push({ severity: "medium", label: m.title, detail: "Milestone lewat jadwal", href: milestoneHref(project) });
    }
  }
  blockers.sort((a, b) => Number(a.severity !== "high") - Number(b.severity !== "high"));

  const upcoming: Deadline[] = [];
  const add = (label: string, date: string, href: string) => {
    const days = daysUntil(date, today);
    if (days >= 0 && days <= 14) upcoming.push({ label, date, days, href });
  };
  if (project.submission_deadline) add("Pengumpulan proyek", dayOf(project.submission_deadline), `${projectBase(project)}/submission`);
  open.forEach((t) => t.due_date && add(t.title, t.due_date, taskHref(project, t.id)));
  milestones.forEach((m) => m.status !== "completed" && m.due_date && add(m.title, m.due_date, milestoneHref(project)));
  deliverables.forEach((d) => !isReady(d) && d.due_at && add(d.title, dayOf(d.due_at), deliverableHref(project, d.id)));
  upcoming.sort((a, b) => a.days - b.days);

  const average = members.length ? open.filter((t) => t.assignee_id).length / members.length : 0;
  const workload: Workload[] = members
    .map((m) => {
      const mine = open.filter((t) => t.assignee_id === m.id);
      return {
        memberId: m.id,
        name: m.name,
        open: mine.length,
        overdue: mine.filter((t) => t.due_date && daysUntil(t.due_date, today) < 0).length,
        upcoming: mine.filter((t) => {
          if (!t.due_date) return false;
          const days = daysUntil(t.due_date, today);
          return days >= 0 && days <= 7;
        }).length,
        // A rough signal from task counts only, never a judgement of the person.
        maybeOverloaded: members.length > 1 && mine.length >= 4 && mine.length >= average * 1.5,
      };
    })
    .sort((a, b) => b.open - a.open);

  return {
    completion: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
    totalTasks: tasks.length,
    doneTasks: done,
    openTasks: open.length,
    overdueTasks: overdue.length,
    readiness: { percent: readiness.percent, ready: readiness.ready, total: readiness.total },
    daysToSubmission,
    upcoming: upcoming.slice(0, 5),
    changes: activities.slice(0, 5).map((a) => ({ text: describeActivity(a), at: a.created_at })),
    blockers: blockers.slice(0, 8),
    workload,
    unassignedOpen: open.filter((t) => !t.assignee_id).length,
  };
}

export function describeActivity(a: Activity): string {
  const meta = a.metadata ?? {};
  const title = [meta.title, meta.name].find((v): v is string => typeof v === "string");
  const verb = a.action.replace(/[._]/g, " ");
  return title ? `${verb}: ${clip(title, 80)}` : verb;
}

/** Compact, bounded context. Records get short refs so the model never handles real ids. */
export function buildContext(data: ProjectData, now = new Date(), limits: ContextLimits = LIMITS) {
  const { project } = data;
  const today = todayISO(undefined, now);
  const facts = computeFacts(data, now);
  const refs = new Map<string, EvidenceRef>();
  const register = (prefix: string, index: number, kind: RefKind, id: string, label: string, href: string | null) => {
    const ref = `${prefix}${index + 1}`;
    refs.set(ref, { ref, kind, id, label, href });
    return ref;
  };

  const members = data.members.slice(0, 30).map((m, i) => {
    const load = facts.workload.find((w) => w.memberId === m.id);
    return {
      ref: register("U", i, "member", m.id, m.name, null),
      name: m.name,
      open: load?.open ?? 0,
      overdue: load?.overdue ?? 0,
      dueIn7Days: load?.upcoming ?? 0,
    };
  });
  const memberRef = (id: string | null) => [...refs.values()].find((r) => r.kind === "member" && r.id === id)?.ref ?? null;

  const tasks = rankTasks(data.tasks, today).slice(0, limits.tasks).map((t, i) => ({
    ref: register("T", i, "task", t.id, t.title, taskHref(project, t.id)),
    title: clip(t.title, 120),
    status: t.status,
    priority: t.priority,
    due: t.due_date,
    pic: memberRef(t.assignee_id),
  }));
  const deliverables = [...data.deliverables]
    .sort((a, b) => Number(isReady(a)) - Number(isReady(b)))
    .slice(0, limits.deliverables)
    .map((d, i) => ({
      ref: register("D", i, "deliverable", d.id, d.title, deliverableHref(project, d.id)),
      title: clip(d.title, 120),
      status: d.status,
      due: d.due_at ? dayOf(d.due_at) : null,
      pic: memberRef(d.assignee_id),
    }));
  const milestones = [...data.milestones]
    .sort((a, b) => Number(a.status === "completed") - Number(b.status === "completed"))
    .slice(0, limits.milestones)
    .map((m, i) => ({
      ref: register("M", i, "milestone", m.id, m.title, milestoneHref(project)),
      title: clip(m.title, 120),
      status: m.status,
      due: m.due_date,
    }));
  // Newest 20, presented oldest first so the discussion reads naturally.
  const messages = data.messages.slice(0, limits.messages).reverse().map((m, i) => ({
    ref: register("C", i, "message", m.id, clip(m.body, 60), `/w/${project.workspace_id}/chat/${m.channelId}?m=${m.id}`),
    from: memberRef(m.senderId),
    date: dayOf(m.createdAt),
    text: clip(m.body, 240),
  }));

  const context = {
    today,
    project: {
      name: project.name,
      competition: project.competition_name,
      status: project.status,
      submissionDate: project.submission_deadline ? dayOf(project.submission_deadline) : null,
      description: project.description ? clip(project.description, 300) : null,
    },
    stats: {
      completionPercent: facts.completion,
      totalTasks: facts.totalTasks,
      openTasks: facts.openTasks,
      overdueTasks: facts.overdueTasks,
      unassignedOpenTasks: facts.unassignedOpen,
      deliverablesReady: `${facts.readiness.ready}/${facts.readiness.total}`,
      daysToSubmission: facts.daysToSubmission,
    },
    members,
    tasks,
    deliverables,
    milestones,
    recentActivity: data.activities.slice(0, limits.activities).map((a) => `${dayOf(a.created_at)} ${describeActivity(a)}`),
    chat: messages,
  };

  return { context, refs, facts, today };
}
