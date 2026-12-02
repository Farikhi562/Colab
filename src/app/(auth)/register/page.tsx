import type { Metadata } from "next";
import Link from "next/link";
import { RegisterForm } from "@/features/auth/auth-forms";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : "/login";
  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight">Bikin akun dulu, yuk ✨</h1>
      <p className="mt-1.5 mb-7 text-[15px] text-muted-foreground">Free for student teams. Takes less than a minute.</p>
      <RegisterForm next={next} />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href={loginHref} className="font-semibold text-primary hover:underline">Sign in</Link>
      </p>
    </>
  );
}
