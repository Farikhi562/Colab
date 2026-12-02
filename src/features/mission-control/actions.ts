"use server";

import { createHash } from "node:crypto";
import { requireUser } from "@/lib/auth";
import { todayISO } from "@/lib/dates";
import { fail, zodFail } from "@/lib/errors";
import type { ActionResult } from "@/lib/types";
import { uuid } from "@/lib/validation";
import { createTaskAction } from "@/features/tasks/actions";
import { buildContext } from "./facts";
import { askGemini, isAiConfigured } from "./gemini";
import { createRateLimiter, createTtlCache } from "./limits";
import { loadProjectData } from "./load";
import { approvalProblem, approvalSchema, askSchema, resolveAnalysis, type Analysis } from "./schema";

const rateLimit = createRateLimiter(60 * 60 * 1000);
const cache = createTtlCache<Analysis>(5 * 60 * 1000);
const NO_ACCESS = "Project tidak ditemukan atau kamu tidak punya akses.";

const hourlyLimit = () => {
  const value = Number(process.env.AI_RATE_LIMIT_PER_HOUR);
  return Number.isInteger(value) && value > 0 ? value : 10;
};

/** Read-only: answers a question about one project. Never writes project data. */
export async function analyzeProjectAction(
  workspaceId: string,
  projectId: string,
  input: unknown,
): Promise<ActionResult<{ analysis: Analysis; cached: boolean }>> {
  const { userId } = await requireUser();
  if (!uuid.safeParse(workspaceId).success || !uuid.safeParse(projectId).success) return fail(NO_ACCESS);
  const parsed = askSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);

  let data;
  try {
    data = await loadProjectData(workspaceId, projectId);
  } catch {
    return fail("Gagal membaca data project. Coba lagi ya.");
  }
  if (!data) return fail(NO_ACCESS);
  if (!isAiConfigured()) return fail("AI belum diaktifkan di server (GEMINI_API_KEY belum diisi).");

  const { context, refs, today } = buildContext(data);
  const { question, history } = parsed.data;
  const prompt = [
    `DATA (JSON):\n${JSON.stringify(context)}`,
    history.length ? `PREVIOUS TURNS (use only if relevant):\n${JSON.stringify(history)}` : "",
    `QUESTION FROM ${data.members.find((m) => m.id === userId)?.name ?? "a team member"}:\n${question}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  // Key covers user, project, question and the exact data, so edits invalidate it.
  const key = createHash("sha256").update(JSON.stringify([userId, projectId, process.env.GEMINI_MODEL, prompt])).digest("hex");
  const hit = cache.get(key);
  if (hit) return { ok: true, data: { analysis: hit, cached: true } };

  const wait = rateLimit(userId, hourlyLimit());
  if (wait) return fail(`Batas ${hourlyLimit()} analisis per jam tercapai. Coba lagi ${Math.ceil(wait / 60)} menit lagi.`);

  const result = await askGemini(prompt);
  if (!result.ok) return fail(result.error);
  const analysis = resolveAnalysis(result.text, refs, today);
  if (!analysis) return fail("Format jawaban AI tidak terbaca. Coba lagi ya.");
  cache.set(key, analysis);
  return { ok: true, data: { analysis, cached: false } };
}

/** Creates only the drafts the user approved, after re-checking everything on the server. */
export async function createApprovedTasksAction(
  workspaceId: string,
  projectId: string,
  input: unknown,
): Promise<ActionResult<{ created: string[]; failed: string | null }>> {
  await requireUser();
  if (!uuid.safeParse(workspaceId).success || !uuid.safeParse(projectId).success) return fail(NO_ACCESS);
  const parsed = approvalSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);

  let data;
  try {
    data = await loadProjectData(workspaceId, projectId);
  } catch {
    return fail("Gagal memeriksa data project. Coba lagi ya.");
  }
  if (!data) return fail(NO_ACCESS);
  const problem = approvalProblem(parsed.data, new Set(data.members.map((m) => m.id)), todayISO());
  if (problem) return fail(problem);

  const created: string[] = [];
  for (const task of parsed.data) {
    // Same path as manual task creation, including its validation and RLS.
    const res = await createTaskAction(workspaceId, projectId, {
      title: task.title,
      description: task.description,
      priority: task.priority,
      status: "todo",
      assigneeId: task.assigneeId,
      dueDate: task.dueDate,
    });
    if (!res.ok) return { ok: true, data: { created, failed: `"${task.title}": ${res.error}` } };
    created.push(task.key);
  }
  return { ok: true, data: { created, failed: null } };
}
