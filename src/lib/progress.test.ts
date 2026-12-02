import { describe, expect, it } from "vitest";
import { computeProgress } from "./progress";
import { daysUntil, dueLabel, fromDateTimeLocal, isOverdue, todayISO } from "./dates";
import { positionBetween } from "./utils";

describe("computeProgress", () => {
  it("handles zero tasks", () => {
    expect(computeProgress([], "2026-12-02")).toEqual({ total: 0, todo: 0, inProgress: 0, done: 0, overdue: 0, percent: 0 });
  });
  it("calculates done / total and overdue", () => {
    const s = computeProgress(
      [
        { status: "done", due_date: "2026-11-01" },
        { status: "todo", due_date: "2026-12-01" },
        { status: "in_progress", due_date: "2026-12-02" },
      ],
      "2026-12-02",
    );
    expect(s).toMatchObject({ total: 3, done: 1, todo: 1, inProgress: 1, overdue: 1, percent: 33 });
  });
  it("is 100 when all done", () => {
    expect(computeProgress([{ status: "done", due_date: null }], "2026-12-02").percent).toBe(100);
  });
});

describe("dates", () => {
  it("todayISO respects timezone", () => {
    const instant = new Date("2026-12-02T18:30:00Z"); // 01:30 next day in Jakarta
    expect(todayISO("Asia/Jakarta", instant)).toBe("2026-12-03");
    expect(todayISO("UTC", instant)).toBe("2026-12-02");
  });
  it("daysUntil / isOverdue / dueLabel", () => {
    expect(daysUntil("2026-12-05", "2026-12-02")).toBe(3);
    expect(isOverdue("2026-12-01", "todo", "2026-12-02")).toBe(true);
    expect(isOverdue("2026-12-01", "done", "2026-12-02")).toBe(false);
    expect(dueLabel("2026-12-02", "2026-12-02")).toBe("Hari ini");
    expect(dueLabel("2026-11-29", "2026-12-02")).toBe("Terlambat 3 hari");
  });
  it("fromDateTimeLocal interprets in timezone", () => {
    expect(fromDateTimeLocal("2026-12-31T23:59", "Asia/Jakarta")).toBe("2026-12-31T16:59:00.000Z");
  });
});

describe("positionBetween", () => {
  it("computes fractional positions", () => {
    expect(positionBetween(undefined, undefined)).toBe(1024);
    expect(positionBetween(1024, undefined)).toBe(2048);
    expect(positionBetween(undefined, 1024)).toBe(0);
    expect(positionBetween(1, 2)).toBe(1.5);
  });
});

import { sortTasks } from "./task-sort";
describe("sortTasks", () => {
  const base = { updated_at: "2026-01-01" };
  const t = [
    { ...base, id: "a", due_date: null, priority: "high" as const },
    { ...base, id: "b", due_date: "2026-12-05", priority: "low" as const },
    { ...base, id: "c", due_date: "2026-12-05", priority: "high" as const },
  ];
  it("sorts by deadline then priority, nulls last", () => {
    expect(sortTasks(t, "deadline").map((x) => x.id)).toEqual(["c", "b", "a"]);
  });
  it("sorts by priority then deadline", () => {
    expect(sortTasks(t, "priority").map((x) => x.id)).toEqual(["c", "a", "b"]);
  });
});
