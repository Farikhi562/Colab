import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { OnboardingWizard } from "@/features/onboarding/onboarding-wizard";
import { requireUser } from "@/lib/auth";
import { listMyWorkspaces } from "@/lib/data/workspaces";

export const metadata: Metadata = { title: "Mulai" };
export const dynamic = "force-dynamic";

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const { profile } = await requireUser();
  const { step } = await searchParams;
  const workspaces = await listMyWorkspaces();
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="bg-dots pointer-events-none absolute inset-0 opacity-60" aria-hidden />
      <div className="pointer-events-none absolute -top-40 left-1/2 size-[560px] -translate-x-1/2 rounded-full bg-primary-soft blur-3xl" aria-hidden />
      <div className="relative flex min-h-dvh flex-col px-5 py-6">
        <div className="flex items-center justify-between">
          <Logo />
          {workspaces.length > 0 && (
            <Link href="/dashboard" className="text-sm font-semibold text-muted-foreground hover:text-foreground">Kembali ke aplikasi</Link>
          )}
        </div>
        <main className="flex flex-1 items-center justify-center py-10">
          <OnboardingWizard name={profile.full_name} startAt={step === "workspace" ? 1 : 0} />
        </main>
      </div>
    </div>
  );
}
