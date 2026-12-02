import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "@/features/auth/auth-forms";

export const metadata: Metadata = { title: "Atur ulang kata sandi" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight">Lupa kata sandi?</h1>
      <p className="mt-1.5 mb-7 text-[15px] text-muted-foreground">Tenang, kami kirim tautan atur ulang ke emailmu.</p>
      <ForgotPasswordForm />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-semibold text-primary hover:underline">Kembali ke halaman masuk</Link>
      </p>
    </>
  );
}
