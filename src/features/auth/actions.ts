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
  if (m.includes("invalid login credentials")) return "Email atau kata sandi salah.";
  if (m.includes("email not confirmed")) return "Konfirmasi emailmu dulu. Cek kotak masuk.";
  if (m.includes("already registered")) return "Akun dengan email ini sudah ada. Coba masuk.";
  if (m.includes("rate limit") || m.includes("too many")) return "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
  if (m.includes("password")) return message;
  return "Permintaan itu gagal. Coba lagi ya.";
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
  return { ok: true, data: undefined, message: "Kalau akunnya ada, tautan atur ulang sedang dikirim." };
}

export async function updatePasswordAction(input: unknown): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return fail(authMessage(error.message));
  redirect("/dashboard");
}
