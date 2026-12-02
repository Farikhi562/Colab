import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageContainer, PageHeader } from "@/components/app-shell/page-header";
import { requireUser } from "@/lib/auth";
import { listProjects } from "@/lib/data/projects";
import { createClient } from "@/lib/supabase/server";
import { getWorkspaceOr404, listMembers } from "@/lib/data/workspaces";
import { CreditMeter } from "@/features/credits/credit-meter";
import { getAiUsage } from "@/features/credits/credits";
import { Companion } from "@/features/companion/companion";
import { ContextPicker } from "@/features/companion/context-picker";
import { PreferencesPanel } from "@/features/companion/preferences";
import { readPreferences } from "@/features/companion/shared";
import { isAiConfigured } from "@/features/mission-control/gemini";

export const metadata: Metadata = { title: "AI Companion" };
export const maxDuration = 60;

export default async function CompanionPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ project?: string }>;
}) {
  const { workspaceId } = await params;
  const { userId, profile } = await requireUser();
  await getWorkspaceOr404(workspaceId);
  const [all, members] = await Promise.all([listProjects(workspaceId), listMembers(workspaceId)]);
  const projectId = (await searchParams).project || null;
  if (projectId && !all.some((p) => p.id === projectId)) notFound();
  const usage = await getAiUsage(await createClient(), workspaceId);
  const projects = all.filter((p) => p.status !== "archived" || p.id === projectId).map((p) => ({ id: p.id, name: p.name }));

  return (
    <PageContainer className="max-w-[920px]">
      <PageHeader
        eyebrow="Teman kerja & belajarmu ✨"
        title="AI Companion"
        description="Rencanakan hari, pecah tugas, nulis, latihan pitch, atau tanya apa aja."
        actions={<ContextPicker workspaceId={workspaceId} value={projectId ?? ""} projects={projects} />}
      />
      <div className="flex flex-col gap-4">
        <CreditMeter usage={usage} />
        <PreferencesPanel initial={readPreferences(profile.preferences?.ai)} />
        {/* key: each context has its own conversation */}
        <Companion
          key={projectId ?? "personal"}
          workspaceId={workspaceId}
          userId={userId}
          projectId={projectId}
          projects={projects}
          members={members.map((m) => ({ id: m.user_id, name: m.profile.full_name }))}
          aiReady={isAiConfigured()}
        />
      </div>
    </PageContainer>
  );
}
