import type { Metadata } from "next";
import Link from "next/link";
import { PageContainer, PageHeader } from "@/components/app-shell/page-header";
import { ProfileForm } from "@/features/profile/profile-form";
import { AccountPreferencesForm } from "@/features/profile/account-preferences";
import { requireUser } from "@/lib/auth";
import type { AccountPreferences } from "@/lib/types";

export const metadata: Metadata = { title: "Profil" };

export default async function ProfilePage() {
  const { profile } = await requireUser();
  const preferences: AccountPreferences = profile.preferences ?? {
    theme: "light",
    notifications: { taskAssignments: true, taskMentions: true, messageMentions: true, taskComments: true, projectActivity: true, deadlineReminders: true, milestoneReminders: true },
  };
  return (
    <PageContainer className="max-w-[760px]">
      <PageHeader title="Pengaturan profil" description="Tampilanmu di mata rekan setim." />
      <section className="rounded-2xl border bg-card p-5 shadow-soft sm:p-6">
        <ProfileForm profile={profile} />
      </section>
      <section className="mt-6 rounded-2xl border bg-card p-5 shadow-soft sm:p-6">
        <h2 className="mb-1 font-bold">Preferensi akun</h2>
        <p className="mb-5 text-[13px] text-muted-foreground">Atur tampilan dan notifikasi yang kamu terima.</p>
        <AccountPreferencesForm initial={preferences} />
      </section>
      <section className="mt-6 flex flex-col gap-3 rounded-2xl border bg-card p-5 shadow-soft sm:flex-row sm:items-center">
        <div className="flex-1">
          <p className="text-sm font-semibold">Kata sandi</p>
          <p className="text-[13px] text-muted-foreground">Pilih kata sandi baru untuk akunmu.</p>
        </div>
        <Link href="/reset-password" className="text-sm font-semibold text-primary hover:underline">Ganti kata sandi →</Link>
      </section>
    </PageContainer>
  );
}
