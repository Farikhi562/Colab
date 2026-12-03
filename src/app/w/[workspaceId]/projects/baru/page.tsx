import type { Metadata } from "next";
import { PageContainer, PageHeader } from "@/components/app-shell/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { getAiUsage, getWorkspacePlan } from "@/features/credits/credits";
import { IntakeFlow } from "@/features/intake/intake-flow";
import { listProjects } from "@/lib/data/projects";
import { canManageProjects, getWorkspaceOr404 } from "@/lib/data/workspaces";
import { planOf } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Buat Project Kompetisi" };
/** Reading a long guidebook can take well over a minute. */
export const maxDuration = 120;

export default async function IntakePage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  const workspace = await getWorkspaceOr404(workspaceId);
  const supabase = await createClient();
  const [usage, current, projects] = await Promise.all([
    getAiUsage(supabase, workspaceId), getWorkspacePlan(supabase, workspaceId), listProjects(workspaceId),
  ]);
  const limit = planOf(current.plan).limits.activeProjects;
  const full = limit !== null && projects.filter((p) => ["planning", "active", "submitted"].includes(p.status)).length >= limit;

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader
        title="Lombanya apa? Ceritain aja."
        description="Ceritakan lombanya atau unggah flyer dan guidebook. AI akan bantu menyiapkan project, milestone, dan checklist persiapanmu."
      />
      {!canManageProjects(workspace.role) ? (
        <EmptyState emoji="🔒" title="Khusus pemilik dan admin" description="Minta pemilik atau admin ruang kerja untuk membuat project." />
      ) : full ? (
        // Say so before a credit is spent on a project that cannot be created.
        <EmptyState
          emoji="🧺"
          title="Batas proyek aktif tercapai"
          description="Selesaikan atau arsipkan proyek yang sedang aktif dulu, baru buat yang baru. Paket berbayar segera hadir."
        />
      ) : (
        <IntakeFlow workspaceId={workspaceId} credits={usage?.remaining ?? null} />
      )}
    </PageContainer>
  );
}
