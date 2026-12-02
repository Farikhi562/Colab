import type { PostgrestError } from "@supabase/supabase-js";
import type { ZodError } from "zod";
import { dbMessage } from "./localize";
import type { ActionResult } from "./types";

/** Turn a database error into a message that's safe and friendly to show users. */
export function friendlyDbError(error: Pick<PostgrestError, "code" | "message"> | null | undefined): string {
  if (!error) return "Terjadi kesalahan. Coba lagi ya.";
  switch (error.code) {
    case "42501":
      // Our RPCs raise human-readable messages with this code.
      return error.message.startsWith("new row violates") || error.message.startsWith("permission denied")
        ? "Kamu tidak punya izin untuk itu."
        : dbMessage(error.message);
    case "23505":
      return error.message.includes("duplicate key") ? "Data itu sudah ada." : dbMessage(error.message);
    case "23514":
      return error.message.includes("violates check constraint") ? "Ada isian yang tidak valid. Cek lagi formulirnya." : dbMessage(error.message);
    case "P0001":
    case "P0002":
    case "22023":
      return dbMessage(error.message);
    case "PGRST116":
      return "Tidak ditemukan, atau kamu tidak punya akses.";
    default:
      return "Terjadi kesalahan. Coba lagi ya.";
  }
}

export function fail(error: string, fieldErrors?: Record<string, string[] | undefined>): ActionResult<never> {
  return { ok: false, error, fieldErrors };
}

export function zodFail(error: ZodError): ActionResult<never> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return { ok: false, error: error.issues[0]?.message ?? "Cek lagi formulirnya.", fieldErrors };
}
