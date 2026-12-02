"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { fail, zodFail } from "@/lib/errors";
import { safeNext } from "@/lib/safe-redirect";
import type { ActionResult } from "@/lib/types";
import { forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from "@/lib/validation";

function authMessage(message: string) {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "Email or password is incorrect.";
  if (m.includes("email not confirmed")) return "Please confirm your email first. Check your inbox.";
  if (m.includes("already registered")) return "An account with this email already exists. Try signing in.";
  if (m.includes("rate limit") || m.includes("too many")) return "Too many attempts. Please wait a moment and try again.";
  if (m.includes("password")) return message;
  return "We couldn't complete that. Please try again.";
}

export async function signInAction(input: unknown, next?: string): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return fail(authMessage(error.message));
  redirect(safeNext(next));
}

export async function signUpAction(
  input: unknown,
  next?: string,
): Promise<ActionResult<{ needsConfirmation: boolean; email: string }>> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { email, password, fullName } = parsed.data;
  const supabase = await createClient();
  const redirectNext = safeNext(next, "/onboarding");
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${env.siteUrl}/auth/callback?next=${encodeURIComponent(redirectNext)}`,
    },
  });
  if (error) return fail(authMessage(error.message));
  if (data.session) redirect(redirectNext);
  // Email confirmation is enabled: the user must click the link we sent.
  return { ok: true, data: { needsConfirmation: true, email } };
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function requestPasswordResetAction(input: unknown): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${env.siteUrl}/auth/callback?next=/reset-password`,
  });
  // Always respond the same way to avoid account enumeration.
  if (error && error.message.toLowerCase().includes("rate")) return fail(authMessage(error.message));
  return { ok: true, data: undefined, message: "If an account exists, a reset link is on its way." };
}

export async function updatePasswordAction(input: unknown): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return fail(authMessage(error.message));
  redirect("/dashboard");
}
