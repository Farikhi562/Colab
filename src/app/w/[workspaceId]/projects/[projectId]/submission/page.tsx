import type { Metadata } from "next";
import { PageContainer } from "@/components/app-shell/page-header";
import { SubmissionCenter } from "@/features/deliverables/components/submission-center";
import { getProjectOr404 } from "@/lib/data/projects";
import { listDeliverables } from "@/lib/data/resources";
import { getWorkspaceOr404, listMembers } from "@/lib/data/workspaces";

export const metadata: Metadata = { title: "Pusat Pengumpulan" };

export default async function SubmissionPage({ params }: { params: Promise<{ workspaceId: string; projectId: string }> }) {
  const { workspaceId, projectId } = await params;
  const workspace = await getWorkspaceOr404(workspaceId);
  const project = await getProjectOr404(workspaceId, projectId);
  const [deliverables, members] = await Promise.all([listDeliverables(projectId), listMembers(workspaceId)]);
  return (
    <PageContainer>
      <SubmissionCenter
        base={`/w/${workspaceId}/projects/${projectId}`}
        deliverables={deliverables}
        members={members}
        role={workspace.role}
        submissionDeadline={project.submission_deadline}
      />
    </PageContainer>
  );
}
