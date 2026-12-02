import type { Metadata } from "next";
import { PageContainer, PageHeader } from "@/components/app-shell/page-header";
import { DangerZone } from "@/features/workspace/components/danger-zone";
import { WorkspaceForm } from "@/features/workspace/components/workspace-form";
import { formatDate } from "@/lib/dates";
import { canEditWorkspace, getWorkspaceOr404, listMembers } from "@/lib/data/workspaces";
import { listProjects } from "@/lib/data/projects";
import { ROLE_LABEL } from "@/lib/constants";
import { PlanCard } from "@/features/credits/plan-card";

export const metadata: Metadata = { title: "Workspace settings" };

export default async function SettingsPage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  const workspace = await getWorkspaceOr404(workspaceId);
  const [members, projects] = await Promise.all([listMembers(workspaceId), listProjects(workspaceId)]);
  const editable = canEditWorkspace(workspace.role);
  const owner = members.find((m) => m.role === "owner");

  return (
    <PageContainer className="max-w-[820px]">
      <PageHeader title="Workspace settings" description="Your team's home base." />
      <div className="flex flex-col gap-6">
        <section className="rounded-2xl border bg-card p-5 shadow-soft sm:p-6">
          <h2 className="mb-1 font-bold">General</h2>
          <p className="mb-5 text-[13px] text-muted-foreground">
            {editable ? "Name, icon and description shown to your team." : `Only the owner can change these. Your role: ${ROLE_LABEL[workspace.role]}.`}
          </p>
          <WorkspaceForm workspace={workspace} readOnly={!editable} />
        </section>
        <section className="grid grid-cols-2 gap-3 rounded-2xl border bg-card p-5 text-sm shadow-soft sm:grid-cols-4">
          {[
            { label: "Owner", value: owner?.profile.full_name ?? "—" },
            { label: "Members", value: members.length },
            { label: "Projects", value: projects.length },
            { label: "Created", value: formatDate(workspace.created_at) },
          ].map((s) => (
            <div key={s.label}>
              <p className="text-xs font-semibold text-muted-foreground">{s.label}</p>
              <p className="mt-0.5 truncate font-bold">{s.value}</p>
            </div>
          ))}
        </section>
        <PlanCard
          workspaceId={workspaceId}
          members={members.length}
          activeProjects={projects.filter((p) => p.status === "planning" || p.status === "active").length}
        />
        <DangerZone workspaceId={workspaceId} workspaceName={workspace.name} role={workspace.role} />
      </div>
    </PageContainer>
  );
}
