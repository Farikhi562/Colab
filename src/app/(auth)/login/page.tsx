import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/features/auth/auth-forms";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const registerHref = next ? `/register?next=${encodeURIComponent(next)}` : "/register";
  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight">Hey, welcome back! 👋</h1>
      <p className="mt-1.5 mb-7 text-[15px] text-muted-foreground">Yuk, lanjut progres project kamu.</p>
      <LoginForm next={next} initialError={error === "link" ? "That link is invalid or has expired. Please try again." : undefined} />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        New here?{" "}
        <Link href={registerHref} className="font-semibold text-primary hover:underline">Create an account</Link>
      </p>
    </>
  );
}
