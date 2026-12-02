import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageContainer, PageHeader } from "@/components/app-shell/page-header";
import { Button } from "@/components/ui/button";
import { listProjects } from "@/lib/data/projects";
import { getWorkspaceOr404 } from "@/lib/data/workspaces";
import { createClient } from "@/lib/supabase/server";
import { CreditMeter } from "@/features/credits/credit-meter";
import { getAiUsage } from "@/features/credits/credits";
import { computeFacts } from "@/features/mission-control/facts";
import { isAiConfigured } from "@/features/mission-control/gemini";
import { loadProjectData } from "@/features/mission-control/load";
import { MissionControl } from "@/features/mission-control/mission-control";
import { ProjectPicker } from "@/features/mission-control/project-picker";

export const metadata: Metadata = { title: "AI Mission Control" };
// The AI request has its own 30 s timeout; leave room for it.
export const maxDuration = 60;

export default async function MissionControlPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ project?: string }>;
}) {
  const { workspaceId } = await params;
  await getWorkspaceOr404(workspaceId);
  const all = await listProjects(workspaceId);
  const projects = all.filter((p) => p.status !== "archived");
  const requested = (await searchParams).project;
  const projectId = requested ?? projects[0]?.id;

  if (!projectId) {
    return (
      <PageContainer>
        <PageHeader title="AI Mission Control" description="Buat project dulu, baru kita analisis bareng." />
        <Button asChild>
          <Link href={`/w/${workspaceId}/projects?new=1`}>Buat project</Link>
        </Button>
      </PageContainer>
    );
  }

  const data = await loadProjectData(workspaceId, projectId);
  if (!data) notFound();
  const usage = await getAiUsage(await createClient(), workspaceId);
  const options = projects.some((p) => p.id === projectId) ? projects : [data.project, ...projects];

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Chief of staff timmu ✨"
        title="AI Mission Control"
        description="Tanya kondisi project, temukan blocker, dan ubah saran jadi task."
        actions={<ProjectPicker workspaceId={workspaceId} value={projectId} projects={options.map((p) => ({ id: p.id, name: p.name }))} />}
      />
      <div className="mb-5">
        <CreditMeter usage={usage} />
      </div>
      {/* key: switching project starts a fresh conversation */}
      <MissionControl key={projectId} workspaceId={workspaceId} projectId={projectId} facts={computeFacts(data)} members={data.members} aiReady={isAiConfigured()} />
    </PageContainer>
  );
}
