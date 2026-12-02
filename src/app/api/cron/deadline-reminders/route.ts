import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

function authorized(request: NextRequest, secret: string) {
  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Hourly deadline reminders for external schedulers (e.g. Vercel Cron, which
 * sends `Authorization: Bearer $CRON_SECRET`). The database independently
 * verifies the same secret (hash stored in private.scheduler_secrets), so this
 * route needs no service-role key. Reminder generation is idempotent.
 */
async function handle(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) {
    return NextResponse.json({ error: "CRON_SECRET is not configured (min. 32 chars)" }, { status: 503 });
  }
  if (!authorized(request, secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const supabase = createClient(env.supabaseUrl, env.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.rpc("run_scheduled_reminders", { _secret: secret });
  if (error) {
    return NextResponse.json({ error: error.code === "42501" ? "Database rejected the scheduler secret" : "Reminder job failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true, created: data ?? 0, at: new Date().toISOString() });
}

export const GET = handle;
export const POST = handle;
