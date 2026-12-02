import { describe, expect, it } from "vitest";
import type { Deliverable, Project, Task } from "@/lib/types";
import { buildContext, computeFacts, LIMITS, type ProjectData } from "./facts";
import { createRateLimiter, createTtlCache } from "./limits";
import { approvalProblem, approvalSchema, resolveAnalysis } from "./schema";

const now = new Date("2026-12-03T05:00:00Z");
const ANA = "11111111-1111-4111-8111-111111111111";
const BUDI = "22222222-2222-4222-8222-222222222222";
const OUTSIDER = "33333333-3333-4333-8333-333333333333";

const task = (n: number, patch: Partial<Task> = {}): Task => ({
  id: `task-${n}`, project_id: "p1", workspace_id: "w1", title: `Task ${n}`, description: null, assignee_id: ANA,
  priority: "medium", status: "todo", due_date: null, position: n, completed_at: null, created_by: ANA,
  created_at: now.toISOString(), updated_at: now.toISOString(), ...patch,
});

const data = (patch: Partial<ProjectData> = {}): ProjectData => ({
  project: { id: "p1", workspace_id: "w1", name: "Lomba", competition_name: null, description: null, status: "active", submission_deadline: "2026-12-08T10:00:00Z" } as Project,
  tasks: [
    task(1, { due_date: "2026-12-01" }),
    task(2, { assignee_id: null, priority: "high" }),
    task(3, { status: "done", due_date: "2026-11-01" }),
    task(4, { assignee_id: BUDI, due_date: "2026-12-20" }),
  ],
  deliverables: [{ id: "d1", title: "Proposal", status: "in_progress", due_at: null, assignee_id: null } as Deliverable],
  milestones: [], activities: [], messages: [],
  members: [{ id: ANA, name: "Ana" }, { id: BUDI, name: "Budi" }],
  ...patch,
});

describe("computeFacts", () => {
  const facts = computeFacts(data(), now);

  it("counts progress, overdue and workload from the records", () => {
    expect(facts).toMatchObject({ completion: 25, openTasks: 3, overdueTasks: 1, unassignedOpen: 1, daysToSubmission: 5 });
    expect(facts.workload.find((w) => w.memberId === ANA)).toMatchObject({ open: 1, overdue: 1 });
    expect(facts.workload.find((w) => w.memberId === BUDI)).toMatchObject({ open: 1, overdue: 0 });
  });

  it("reports blockers that point at real records and skips finished work", () => {
    expect(facts.blockers.map((b) => b.label)).toEqual(["Task 1", "Task 2", "Proposal"]);
    expect(facts.blockers[0]?.href).toBe("/w/w1/projects/p1/board?task=task-1");
  });
});

describe("buildContext", () => {
  it("stays within limits, keeps open work first and hides real ids", () => {
    const tasks = [...Array.from({ length: 40 }, (_, i) => task(i, { status: "done" })), task(99, { due_date: "2026-11-30" })];
    const messages = Array.from({ length: 30 }, (_, i) => ({ id: `msg-${i}`, channelId: "c1", senderId: ANA, body: "x".repeat(900), createdAt: now.toISOString() }));
    const { context, refs } = buildContext(data({ tasks, messages }), now);
    expect(context.tasks).toHaveLength(LIMITS.tasks);
    expect(context.chat).toHaveLength(LIMITS.messages);
    expect(context.tasks[0]).toMatchObject({ ref: "T1", title: "Task 99" });
    expect(context.chat[0]!.text.length).toBeLessThanOrEqual(240);
    expect(refs.get("T1")?.id).toBe("task-99");
    expect(JSON.stringify(context)).not.toContain(ANA);
    expect(JSON.stringify(context)).not.toContain("task-99");
  });
});

describe("resolveAnalysis", () => {
  const { refs } = buildContext(data(), now);
  const raw = (patch: object) => JSON.stringify({ condition: "at_risk", answer: "ok", ...patch });

  it("drops invented refs, unknown assignees and past dates", () => {
    const result = resolveAnalysis(
      raw({
        risks: [{ text: "r", refs: ["T1", "T999", "U1"] }],
        tasks: [
          { title: "A", priority: "urgent", assigneeRef: "U99", dueDate: "2020-01-01", refs: [] },
          { title: "B", priority: "high", assigneeRef: "U1", dueDate: "2026-12-05", refs: ["D1"] },
          { title: "C", assigneeRef: "T1", dueDate: "2026-02-31" },
        ],
      }),
      refs,
      "2026-12-03",
    )!;
    expect(result.risks[0]?.evidence.map((e) => e.ref)).toEqual(["T1"]);
    expect(result.proposals[0]).toMatchObject({ priority: "medium", assigneeId: null, dueDate: null });
    expect(result.proposals[1]).toMatchObject({ assigneeId: ANA, dueDate: "2026-12-05" });
    expect(result.proposals[2]).toMatchObject({ assigneeId: null, dueDate: null });
  });

  it("rejects output that is not the expected JSON", () => {
    expect(resolveAnalysis("not json", refs, "2026-12-03")).toBeNull();
    expect(resolveAnalysis("{}", refs, "2026-12-03")).toBeNull();
  });
});

describe("approval validation", () => {
  const item = { key: "k", title: "Tulis proposal", description: "", priority: "high", assigneeId: ANA, dueDate: "2026-12-05" };
  const members = new Set([ANA, BUDI]);

  it("accepts a valid draft", () => {
    expect(approvalProblem(approvalSchema.parse([item]), members, "2026-12-03")).toBeNull();
  });

  it("rejects outsiders, past dates, bad input and empty selections", () => {
    expect(approvalProblem(approvalSchema.parse([{ ...item, assigneeId: OUTSIDER }]), members, "2026-12-03")).toMatch(/anggota/);
    expect(approvalProblem(approvalSchema.parse([{ ...item, dueDate: "2026-12-01" }]), members, "2026-12-03")).toMatch(/lewat/);
    expect(approvalSchema.safeParse([{ ...item, assigneeId: "bukan-uuid" }]).success).toBe(false);
    expect(approvalSchema.safeParse([{ ...item, title: " " }]).success).toBe(false);
    expect(approvalSchema.safeParse([]).success).toBe(false);
  });
});

describe("limits", () => {
  it("blocks after the hourly maximum, per user, then recovers", () => {
    const limit = createRateLimiter(3_600_000);
    expect([limit("a", 2, 0), limit("a", 2, 1)]).toEqual([0, 0]);
    expect(limit("a", 2, 2)).toBeGreaterThan(0);
    expect(limit("b", 2, 2)).toBe(0);
    expect(limit("a", 2, 3_600_002)).toBe(0);
  });

  it("expires cached analyses", () => {
    const cache = createTtlCache<string>(300_000);
    cache.set("k", "v", 0);
    expect(cache.get("k", 299_999)).toBe("v");
    expect(cache.get("k", 300_000)).toBeUndefined();
  });
});
