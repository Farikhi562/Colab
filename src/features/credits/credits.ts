// Server-side AI credit accounting. Takes any Supabase-like rpc client so it can be tested.
import { planOf, type PlanId } from "@/lib/plans";

type RpcError = { code?: string; message?: string } | null;
export interface Rpc {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: RpcError }>;
}

export interface AiUsage {
  plan: PlanId;
  limit: number;
  used: number;
  remaining: number;
  /** YYYY-MM-DD, first day of the next month (Asia/Jakarta). */
  resetsOn: string;
}

export async function getAiUsage(client: Rpc, workspaceId: string): Promise<AiUsage | null> {
  const { data, error } = await client.rpc("get_ai_usage", { _workspace_id: workspaceId });
  if (error || !data) return null;
  const row = data as { plan: string; limit: number; used: number; resets_on: string };
  return { plan: planOf(row.plan).id, limit: row.limit, used: row.used, remaining: Math.max(0, row.limit - row.used), resetsOn: row.resets_on };
}

export interface WorkspacePlan {
  plan: PlanId;
  lifetime: boolean;
  storageBytes: number;
}

/** The effective plan, decided by the database. Falls back to the free plan. */
export async function getWorkspacePlan(client: Rpc, workspaceId: string): Promise<WorkspacePlan> {
  const { data } = await client.rpc("get_workspace_plan", { _workspace_id: workspaceId });
  const row = data as { plan: string; lifetime: boolean; storage_bytes: number } | null;
  return { plan: planOf(row?.plan).id, lifetime: Boolean(row?.lifetime), storageBytes: Number(row?.storage_bytes ?? 0) };
}

export type Outcome<T> = { ok: true; data: T } | { ok: false; error: string };

export const EXHAUSTED = "Kredit AI ruang kerja bulan ini sudah habis. Terisi lagi awal bulan depan. Paket berbayar segera hadir.";

/**
 * Runs one provider request under a credit. The credit is kept only when `run`
 * succeeds; failures and exceptions give it back.
 */
export async function withAiCredit<T>(
  client: Rpc,
  workspaceId: string,
  requestKey: string,
  run: () => Promise<Outcome<T>>,
): Promise<Outcome<T>> {
  const { data, error } = await client.rpc("reserve_ai_credit", { _workspace_id: workspaceId, _request_key: requestKey });
  const reservation = data as { status?: string; id?: string } | null;
  if (error || !reservation) return { ok: false, error: "Kredit AI belum bisa diperiksa. Coba lagi ya." };
  if (reservation.status === "exhausted") return { ok: false, error: EXHAUSTED };
  if (reservation.status === "duplicate") return { ok: false, error: "Permintaan ini sudah diproses. Tunggu hasilnya ya." };

  const release = () => client.rpc("release_ai_credit", { _id: reservation.id });
  let result: Outcome<T>;
  try {
    result = await run();
  } catch (cause) {
    await release();
    throw cause;
  }
  if (!result.ok) {
    await release();
    return result;
  }
  const confirmed = await client.rpc("confirm_ai_credit", { _id: reservation.id });
  if (confirmed.error) console.error(`[credits] confirm failed: ${confirmed.error.code ?? "unknown"}`);
  return result;
}
