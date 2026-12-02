import { describe, expect, it } from "vitest";
import type { Deliverable, Project, Resource, Task } from "@/lib/types";
import type { ProjectData } from "@/features/mission-control/facts";
import { buildPersonalContext, buildProjectContext, type PersonalData } from "./context";
import { aiPreferencesSchema, companionInputSchema, readPreferences, recentHistory, resolveReply, type Targets } from "./shared";

const now = new Date("2026-12-03T05:00:00Z");
const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const prefs = readPreferences(undefined);

const task = (n: number, patch: Partial<Task> = {}): Task => ({
  id: `task-${n}`, project_id: "proj-1", workspace_id: "w1", title: `Task ${n}`, description: null, assignee_id: ME,
  priority: "medium", status: "todo", due_date: null, position: n, completed_at: null, created_by: ME,
  created_at: now.toISOString(), updated_at: now.toISOString(), ...patch,
});
const project = { id: "proj-1", workspace_id: "w1", name: "Lomba", status: "active", submission_deadline: null, competition_name: null, description: null } as Project;

const personal: PersonalData = {
  projects: [project],
  tasks: [task(1, { due_date: "2026-12-04" }), task(2, { assignee_id: OTHER }), task(3, { status: "done", completed_at: "2026-12-01T00:00:00Z" })],
  deliverables: [],
};

const projectData: ProjectData = {
  project, tasks: personal.tasks, deliverables: [{ id: "d1", title: "Proposal", status: "in_progress", due_at: null, assignee_id: ME } as Deliverable],
  milestones: [], activities: [], messages: [{ id: "m1", channelId: "c", senderId: OTHER, body: "rahasia tim", createdAt: now.toISOString() }],
  members: [{ id: ME, name: "Ana" }, { id: OTHER, name: "Budi" }],
};
const resources = [{ title: "Juknis", category: "documents", kind: "link", description: null, external_url: "https://secret.example/x", storage_path: "w1/p/file" } as Resource];

describe("personal context", () => {
  it("contains only the user's own tasks, with progress, and no real ids", () => {
    const { context } = buildPersonalContext("workload", ME, "Ana Putri", prefs, personal, now);
    const json = JSON.stringify(context);
    expect(json).toContain("Task 1");
    expect(json).not.toContain("Task 2");
    expect(context.finishedLast7Days).toMatchObject({ count: 1 });
    expect(context.user).toEqual({ firstName: "Ana" });
    expect(json).not.toMatch(/task-1|proj-1|11111111/);
  });

  it("skips the workload for requests that do not need it", () => {
    expect(buildPersonalContext("explain", ME, "Ana", prefs, personal, now).context.myTasks).toBeUndefined();
  });

  it("includes only preferences the user actually set", () => {
    const set = readPreferences({ language: "en", interests: "UI" });
    expect(buildPersonalContext("chat", ME, "Ana", set, personal, now).context.user).toEqual({ firstName: "Ana", preferences: { language: "en", interests: "UI" } });
  });
});

describe("project context", () => {
  it("selects sections by intent", () => {
    const explain = buildProjectContext("explain", ME, "Ana", prefs, projectData, resources, now).context;
    expect(explain.tasks).toBeUndefined();
    expect(explain.chat).toBeUndefined();
    const write = buildProjectContext("write", ME, "Ana", prefs, projectData, resources, now).context;
    expect(write.chat).toBeDefined();
    expect(write.tasks).toBeUndefined();
  });

  it("sends resource metadata without links or storage paths", () => {
    const json = JSON.stringify(buildProjectContext("chat", ME, "Ana", prefs, projectData, resources, now).context);
    expect(json).toContain("Juknis");
    expect(json).not.toMatch(/secret\.example|w1\/p\/file/);
  });
});

describe("resolveReply", () => {
  const raw = (task: object) => JSON.stringify({ reply: "ok", tasks: [{ title: "A", ...task }] });
  const personalTargets: Targets = { projectId: null, projects: new Map([["P1", "proj-1"]]), members: new Map([["ME", ME]]), userId: ME };

  it("maps refs, folds effort into the description and drops bad values", () => {
    const [p] = resolveReply(raw({ projectRef: "P1", effort: "2 jam", dependsOn: "Riset", dueDate: "2020-01-01" }), personalTargets, "2026-12-03")!.proposals;
    expect(p).toMatchObject({ projectId: "proj-1", assigneeId: ME, dueDate: null, priority: "medium" });
    expect(p!.description).toBe("Estimasi: 2 jam · Setelah: Riset");
  });

  it("never accepts an invented project or member", () => {
    expect(resolveReply(raw({ projectRef: "P9" }), personalTargets, "2026-12-03")!.proposals[0]!.projectId).toBeNull();
    const inProject: Targets = { projectId: "proj-1", projects: new Map(), members: new Map([["U1", ME]]), userId: ME };
    expect(resolveReply(raw({ projectRef: "P1", assigneeRef: OTHER }), inProject, "2026-12-03")!.proposals[0]).toMatchObject({ projectId: "proj-1", assigneeId: null });
  });

  it("rejects non-JSON", () => {
    expect(resolveReply("halo", personalTargets, "2026-12-03")).toBeNull();
  });
});

describe("limits on input", () => {
  it("keeps at most 8 turns and ignores earlier copies of the same question", () => {
    const turns = Array.from({ length: 12 }, (_, i) => ({ role: i % 2 ? ("assistant" as const) : ("user" as const), text: `t${i}` }));
    expect(recentHistory(turns, "new")).toHaveLength(8);
    expect(recentHistory([{ role: "user", text: "q" }, { role: "assistant", text: "a" }], "q")).toEqual([]);
  });

  it("rejects too much history, bad project ids and unknown preference keys", () => {
    const base = { intent: "chat", projectId: null, message: "halo" };
    expect(companionInputSchema.safeParse(base).success).toBe(true);
    expect(companionInputSchema.safeParse({ ...base, history: Array(9).fill({ role: "user", text: "x" }) }).success).toBe(false);
    expect(companionInputSchema.safeParse({ ...base, projectId: "abc" }).success).toBe(false);
    expect(aiPreferencesSchema.safeParse({ religion: "x" }).success).toBe(false);
  });
});
