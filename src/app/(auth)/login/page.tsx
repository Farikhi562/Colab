import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/features/auth/auth-forms";

export const metadata: Metadata = { title: "Masuk" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const registerHref = next ? `/register?next=${encodeURIComponent(next)}` : "/register";
  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight">Halo, selamat datang kembali! 👋</h1>
      <p className="mt-1.5 mb-7 text-[15px] text-muted-foreground">Yuk, lanjut progres proyek kamu.</p>
      <LoginForm next={next} initialError={error === "link" ? "Tautan itu tidak valid atau sudah kedaluwarsa. Coba lagi ya." : undefined} />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Baru di sini?{" "}
        <Link href={registerHref} className="font-semibold text-primary hover:underline">Buat akun</Link>
      </p>
    </>
  );
}
