import type { Metadata } from "next";
import { ResetPasswordForm } from "@/features/auth/auth-forms";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight">Choose a new password</h1>
      <p className="mt-1.5 mb-7 text-[15px] text-muted-foreground">Make it something you&apos;ll remember.</p>
      <ResetPasswordForm />
    </>
  );
}
