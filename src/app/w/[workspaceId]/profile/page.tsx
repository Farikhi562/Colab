import type { Metadata } from "next";
import Link from "next/link";
import { PageContainer, PageHeader } from "@/components/app-shell/page-header";
import { ProfileForm } from "@/features/profile/profile-form";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const { profile } = await requireUser();
  return (
    <PageContainer className="max-w-[760px]">
      <PageHeader title="Profile settings" description="How you appear to your teammates." />
      <section className="rounded-2xl border bg-card p-5 shadow-soft sm:p-6">
        <ProfileForm profile={profile} />
      </section>
      <section className="mt-6 flex flex-col gap-3 rounded-2xl border bg-card p-5 shadow-soft sm:flex-row sm:items-center">
        <div className="flex-1">
          <p className="text-sm font-semibold">Password</p>
          <p className="text-[13px] text-muted-foreground">Choose a new password for your account.</p>
        </div>
        <Link href="/reset-password" className="text-sm font-semibold text-primary hover:underline">Change password →</Link>
      </section>
    </PageContainer>
  );
}
