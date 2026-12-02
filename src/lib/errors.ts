import type { PostgrestError } from "@supabase/supabase-js";
import type { ZodError } from "zod";
import type { ActionResult } from "./types";

/** Turn a database error into a message that's safe and friendly to show users. */
export function friendlyDbError(error: Pick<PostgrestError, "code" | "message"> | null | undefined): string {
  if (!error) return "Something went wrong. Please try again.";
  switch (error.code) {
    case "42501":
      // Our RPCs raise human-readable messages with this code.
      return error.message.startsWith("new row violates") || error.message.startsWith("permission denied")
        ? "You don't have permission to do that."
        : error.message;
    case "23505":
      return error.message.includes("duplicate key") ? "That already exists." : error.message;
    case "23514":
      return error.message.includes("violates check constraint") ? "Some values are invalid. Please review the form." : error.message;
    case "P0001":
    case "P0002":
    case "22023":
      return error.message;
    case "PGRST116":
      return "Not found, or you don't have access.";
    default:
      return "Something went wrong. Please try again.";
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
  return { ok: false, error: error.issues[0]?.message ?? "Please check the form.", fieldErrors };
}
