import type { Metadata } from "next";
import { PageContainer } from "@/components/app-shell/page-header";
import { DeliverablesView } from "@/features/deliverables/components/deliverables-view";
import { requireUser } from "@/lib/auth";
import { getProjectOr404 } from "@/lib/data/projects";
import { listDeliverables } from "@/lib/data/resources";
import { getWorkspaceOr404, listMembers } from "@/lib/data/workspaces";

export const metadata: Metadata = { title: "Deliverables" };

export default async function DeliverablesPage({
  params, searchParams,
}: { params: Promise<{ workspaceId: string; projectId: string }>; searchParams: Promise<{ d?: string }> }) {
  const { workspaceId, projectId } = await params;
  const { d } = await searchParams;
  const { profile } = await requireUser();
  const workspace = await getWorkspaceOr404(workspaceId);
  const project = await getProjectOr404(workspaceId, projectId);
  const [deliverables, members] = await Promise.all([listDeliverables(projectId), listMembers(workspaceId)]);
  return (
    <PageContainer className="max-w-[1000px]">
      <DeliverablesView
        projectId={projectId}
        projectCategory={project.category}
        initial={deliverables}
        members={members}
        currentUserId={profile.id}
        role={workspace.role}
        initialOpenId={d && deliverables.some((x) => x.id === d) ? d : null}
      />
    </PageContainer>
  );
}
