// Pure, intent-based context selection. Only what the request needs is sent.
import { todayISO } from "@/lib/dates";
import { isReady } from "@/lib/deliverables";
import type { AiPreferences, Deliverable, Project, Resource, Task } from "@/lib/types";
import { buildContext, rankTasks, type ContextLimits, type ProjectData } from "@/features/mission-control/facts";
import type { Intent, Targets } from "./shared";

export interface PersonalData {
  projects: Project[];
  /** Tasks assigned to the user in this workspace. */
  tasks: Task[];
  deliverables: Deliverable[];
}

type Section = "stats" | "members" | "tasks" | "deliverables" | "milestones" | "resources" | "chat";

const PROJECT_SECTIONS: Record<Intent, Section[]> = {
  chat: ["stats", "members", "tasks", "deliverables", "milestones", "resources", "chat"],
  decide: ["stats", "members", "tasks", "deliverables", "milestones", "resources", "chat"],
  plan_day: ["stats", "members", "tasks", "deliverables", "milestones"],
  workload: ["stats", "members", "tasks", "deliverables", "milestones"],
  breakdown: ["members", "tasks", "deliverables", "milestones"],
  write: ["deliverables", "resources", "chat"],
  pitch: ["deliverables", "milestones", "resources", "chat"],
  brainstorm: ["deliverables", "resources", "chat"],
  explain: [],
};

/** Intents that need the user's own workload when no project is selected. */
const NEEDS_WORKLOAD: Intent[] = ["chat", "decide", "plan_day", "workload", "breakdown"];

const clip = (value: string, max: number) => (value.length > max ? `${value.slice(0, max - 1)}…` : value);

function aboutUser(name: string, preferences: AiPreferences) {
  const set = Object.fromEntries(Object.entries(preferences).filter(([, v]) => v && v !== "auto"));
  return { firstName: name.split(" ")[0], ...(Object.keys(set).length ? { preferences: set } : {}) };
}

export function buildPersonalContext(
  intent: Intent, userId: string, name: string, preferences: AiPreferences, data: PersonalData, now = new Date(),
) {
  const today = todayISO(undefined, now);
  const active = data.projects.filter((p) => p.status !== "archived").slice(0, 10);
  const projects = new Map(active.map((p, i) => [`P${i + 1}`, p.id]));
  const refOf = (id: string) => [...projects].find(([, projectId]) => projectId === id)?.[0] ?? null;
  const targets: Targets = { projectId: null, projects, members: new Map([["ME", userId]]), userId };

  const context: Record<string, unknown> = {
    today,
    mode: "personal",
    user: aboutUser(name, preferences),
    projects: active.map((p, i) => ({
      ref: `P${i + 1}`,
      name: p.name,
      submissionDate: p.submission_deadline ? todayISO(undefined, new Date(p.submission_deadline)) : null,
    })),
  };

  if (NEEDS_WORKLOAD.includes(intent)) {
    const mine = data.tasks.filter((t) => t.assignee_id === userId);
    const open = mine.filter((t) => t.status !== "done");
    const weekAgo = now.getTime() - 7 * 86_400_000;
    const finished = mine.filter((t) => t.completed_at && new Date(t.completed_at).getTime() >= weekAgo);
    context.myOpenTaskCount = open.length;
    context.myTasks = rankTasks(open, today).slice(0, 30).map((t) => ({
      title: clip(t.title, 120), priority: t.priority, status: t.status, due: t.due_date, project: refOf(t.project_id),
    }));
    context.finishedLast7Days = { count: finished.length, titles: finished.slice(0, 5).map((t) => clip(t.title, 80)) };
    context.myDeliverables = data.deliverables
      .filter((d) => d.assignee_id === userId && !isReady(d))
      .slice(0, 10)
      .map((d) => ({ title: clip(d.title, 120), status: d.status, due: d.due_at?.slice(0, 10) ?? null, project: refOf(d.project_id) }));
  }

  return { context, targets, today };
}

export function buildProjectContext(
  intent: Intent, userId: string, name: string, preferences: AiPreferences, data: ProjectData, resources: Resource[], now = new Date(), limits?: ContextLimits,
) {
  const full = buildContext(data, now, limits);
  const members = new Map(
    [...full.refs.values()].filter((r) => r.kind === "member").map((r) => [r.ref, r.id] as const),
  );
  const me = [...members].find(([, id]) => id === userId)?.[0] ?? null;
  const targets: Targets = { projectId: data.project.id, projects: new Map(), members, userId };

  const all: Record<Section, unknown> = {
    stats: full.context.stats,
    members: full.context.members,
    tasks: full.context.tasks,
    deliverables: full.context.deliverables,
    milestones: full.context.milestones,
    // Metadata only: file contents are never read.
    resources: resources.slice(0, 15).map((r) => ({
      title: clip(r.title, 100), category: r.category, kind: r.kind, note: r.description ? clip(r.description, 120) : null,
    })),
    chat: full.context.chat,
  };

  const context: Record<string, unknown> = {
    today: full.today,
    mode: "project",
    user: { ...aboutUser(name, preferences), ref: me },
    project: full.context.project,
  };
  for (const section of PROJECT_SECTIONS[intent]) context[section] = all[section];

  return { context, targets, today: full.today };
}
