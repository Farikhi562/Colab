import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { formatRupiah, PLAN_LIST, PLANS, planOf } from "@/lib/plans";
import { EXHAUSTED, getAiUsage, withAiCredit, type Rpc } from "./credits";

const client = (reply: (fn: string) => { data?: unknown; error?: { code: string } | null }) => {
  const rpc = vi.fn(async (fn: string) => ({ data: null, error: null, ...reply(fn) }));
  return { client: { rpc } as unknown as Rpc, calls: () => rpc.mock.calls.map((c) => c[0]) };
};
const reserved = (fn: string) => (fn === "reserve_ai_credit" ? { data: { status: "ok", id: "r1" } } : {});

describe("withAiCredit", () => {
  it("keeps the credit only when the provider succeeds", async () => {
    const good = client(reserved);
    expect(await withAiCredit(good.client, "w", "k", async () => ({ ok: true, data: 1 }))).toEqual({ ok: true, data: 1 });
    expect(good.calls()).toEqual(["reserve_ai_credit", "confirm_ai_credit"]);

    const bad = client(reserved);
    await withAiCredit(bad.client, "w", "k", async () => ({ ok: false, error: "provider down" }));
    expect(bad.calls()).toEqual(["reserve_ai_credit", "release_ai_credit"]);

    const thrown = client(reserved);
    await expect(withAiCredit(thrown.client, "w", "k", async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    expect(thrown.calls()).toEqual(["reserve_ai_credit", "release_ai_credit"]);
  });

  it("never calls the provider when exhausted, duplicated or unverifiable", async () => {
    for (const reply of [{ data: { status: "exhausted" } }, { data: { status: "duplicate" } }, { error: { code: "XX000" } }]) {
      const run = vi.fn();
      const result = await withAiCredit(client(() => reply).client, "w", "k", run);
      expect(result.ok).toBe(false);
      expect(run).not.toHaveBeenCalled();
    }
    expect(await withAiCredit(client(() => ({ data: { status: "exhausted" } })).client, "w", "k", vi.fn())).toEqual({ ok: false, error: EXHAUSTED });
  });

  it("keeps AI working before the migration is applied", async () => {
    const missing = client(() => ({ error: { code: "PGRST202" } }));
    expect(await withAiCredit(missing.client, "w", "k", async () => ({ ok: true, data: 2 }))).toEqual({ ok: true, data: 2 });
    expect(await getAiUsage(missing.client, "w")).toBeNull();
  });

  it("reports remaining credits and the reset date", async () => {
    const usage = await getAiUsage(client(() => ({ data: { plan: "pijar", limit: 60, used: 58, resets_on: "2027-01-01" } })).client, "w");
    expect(usage).toEqual({ plan: "pijar", limit: 60, used: 58, remaining: 2, resetsOn: "2027-01-01" });
  });
});

describe("plans", () => {
  it("has the agreed prices and limits, with only PIJAR available", () => {
    expect(PLAN_LIST.map((p) => [p.name, formatRupiah(p.price), p.limits.members, p.limits.activeProjects, p.limits.storageMb, p.limits.aiCredits, p.available])).toEqual([
      ["PIJAR", "Rp0", 5, 1, 500, 60, true],
      ["RAKIT", "Rp39,000", 8, 5, 5120, 300, false],
      ["ORBIT", "Rp99,000", 15, null, 20480, 1000, false],
    ]);
    expect(planOf("unknown").id).toBe("pijar");
  });

  it("matches the credit limits enforced by the database", () => {
    const sql = readFileSync("supabase/migrations/20261208000008_ai_credits.sql", "utf8");
    expect(sql).toContain(`when 'orbit' then ${PLANS.orbit.limits.aiCredits} when 'rakit' then ${PLANS.rakit.limits.aiCredits} else ${PLANS.pijar.limits.aiCredits} end`);
  });
});
