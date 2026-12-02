import { describe, expect, it } from "vitest";
import { computeReadiness, isDeliverableOverdue } from "./deliverables";
import { safeFileName, validateFile } from "./files";

const now = new Date("2026-12-10T05:00:00Z");
describe("computeReadiness", () => {
  it("handles zero deliverables", () => {
    expect(computeReadiness([], now)).toMatchObject({ total: 0, ready: 0, percent: 0, overdue: 0 });
  });
  it("counts approved + submitted as ready and never auto-submits", () => {
    const r = computeReadiness(
      [
        { status: "approved", due_at: null },
        { status: "submitted", due_at: null },
        { status: "in_review", due_at: "2026-12-09T00:00:00Z" },
        { status: "not_started", due_at: "2026-12-20T00:00:00Z" },
      ],
      now,
    );
    expect(r).toMatchObject({ total: 4, ready: 2, percent: 50, overdue: 1, needsReview: 1 });
    expect(r.byStatus.submitted).toBe(1);
  });
  it("approved/submitted items are never overdue", () => {
    expect(isDeliverableOverdue({ status: "approved", due_at: "2026-01-01T00:00:00Z" }, now)).toBe(false);
    expect(isDeliverableOverdue({ status: "in_progress", due_at: "2026-01-01T00:00:00Z" }, now)).toBe(true);
    expect(isDeliverableOverdue({ status: "in_progress", due_at: null }, now)).toBe(false);
  });
  it("rounds 1/3 to 33%", () => {
    expect(computeReadiness([{ status: "approved", due_at: null }, { status: "not_started", due_at: null }, { status: "in_progress", due_at: null }], now).percent).toBe(33);
  });
});

describe("file rules", () => {
  it("accepts allowed types within 25 MB", () => {
    expect(validateFile("Business_Plan.pdf", 1000, "application/pdf")).toBeNull();
    expect(validateFile("model.xlsx", 2_000_000, "")).toBeNull();
  });
  it("rejects bad types, mismatched MIME, empty and oversized files", () => {
    expect(validateFile("evil.exe", 10)).toMatch(/Hanya file PDF/);
    expect(validateFile("page.html", 10, "text/html")).toMatch(/Hanya file PDF/);
    expect(validateFile("fake.pdf", 10, "text/html")).toMatch(/tidak sesuai/);
    expect(validateFile("a.pdf", 0, "application/pdf")).toMatch(/kosong/);
    expect(validateFile("big.zip", 26 * 1024 * 1024, "application/zip")).toMatch(/25 MB/);
  });
  it("sanitises object names", () => {
    expect(safeFileName("Proposal Final (v2)!.PDF")).toBe("Proposal_Final_v2_.pdf");
    expect(safeFileName("../../etc/passwd.pdf")).not.toContain("/");
  });
});

import { PROJECT_TEMPLATES, deliverableSuggestions, shiftDate } from "./templates";
describe("templates", () => {
  it("has the 5 required templates with stages, tasks and deliverables", () => {
    expect(PROJECT_TEMPLATES.map((t) => t.id)).toEqual(["business-plan", "uiux", "hackathon", "scientific-writing", "general"]);
    for (const t of PROJECT_TEMPLATES) {
      expect(t.stages.length).toBeGreaterThan(2);
      expect(t.deliverables.length).toBeGreaterThan(2);
      expect(t.stages.flatMap((s) => s.tasks).length).toBeGreaterThan(3);
    }
  });
  it("matches suggestions by category and shifts dates", () => {
    expect(deliverableSuggestions("Business Plan / ICT")).toContain("Pitch Deck");
    expect(deliverableSuggestions("Hackathon")).toContain("Kode Sumber");
    expect(deliverableSuggestions(null)).toContain("Proposal");
    expect(shiftDate("2027-01-15", -35)).toBe("2026-12-11");
    expect(shiftDate("2026-12-31", 1)).toBe("2027-01-01");
  });
});

import { monthGrid, shiftMonth, isValidMonth } from "./calendar";
describe("calendar grid", () => {
  it("builds a Monday-start 6-week grid", () => {
    const g = monthGrid("2026-12");
    expect(g.days).toHaveLength(42);
    expect(g.from).toBe("2026-11-30"); // Dec 1 2026 is a Tuesday
    expect(g.days).toContain("2026-12-31");
  });
  it("shifts months across years and validates input", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(isValidMonth("2026-13")).toBe(false);
    expect(isValidMonth("2026-02")).toBe(true);
  });
});
