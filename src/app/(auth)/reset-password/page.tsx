import type { Metadata } from "next";
import { ResetPasswordForm } from "@/features/auth/auth-forms";

export const metadata: Metadata = { title: "Pilih kata sandi baru" };

export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight">Pilih kata sandi baru</h1>
      <p className="mt-1.5 mb-7 text-[15px] text-muted-foreground">Buat yang gampang kamu ingat.</p>
      <ResetPasswordForm />
    </>
  );
}
