import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { signOutAction } from "@/features/auth/actions";
import { JoinInviteForm } from "@/features/onboarding/join-invite-form";
import { InstallApp } from "@/features/pwa/install-app";
import { requireUser } from "@/lib/auth";
import { listMyWorkspaces } from "@/lib/data/workspaces";
import { firstName } from "@/lib/utils";

export const metadata: Metadata = { title: "Beranda" };
export const dynamic = "force-dynamic";

/** Sends the user to their last-used workspace; without one, offers to create or join. */
export default async function DashboardPage() {
  const { profile } = await requireUser();
  const workspaces = await listMyWorkspaces();
  if (workspaces.length > 0) {
    const last = (await cookies()).get("last_workspace")?.value;
    const target = workspaces.find((w) => w.id === last) ?? workspaces[0]!;
    redirect(`/w/${target.id}`);
  }

  return (
    <div className="flex min-h-dvh flex-col px-5 py-6">
      <div className="flex items-center justify-between">
        <Logo />
        <form action={signOutAction}>
          <Button type="submit" variant="ghost" size="sm">Keluar</Button>
        </form>
      </div>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10 animate-fade-up">
        <h1 className="text-2xl font-extrabold tracking-tight">Halo, {firstName(profile.full_name)}!</h1>
        <p className="mt-2 mb-6 text-sm text-muted-foreground">
          Kamu belum punya ruang kerja. Buat sendiri, atau gabung ke tim temanmu. Bisa kapan saja.
        </p>
        <div className="flex flex-col gap-6 rounded-2xl border bg-card p-6 shadow-soft">
          <Button asChild size="lg">
            <Link href="/onboarding?step=workspace">Buat ruang kerja</Link>
          </Button>
          <JoinInviteForm />
        </div>
        <div className="mt-4">
          <InstallApp variant="card" />
        </div>
      </main>
    </div>
  );
}
