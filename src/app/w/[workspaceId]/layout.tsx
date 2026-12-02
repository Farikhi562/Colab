import { cookies } from "next/headers";
import { AppShell } from "@/components/app-shell/sidebar";
import { requireUser } from "@/lib/auth";
import { listProjects, listWorkspaceTasks } from "@/lib/data/projects";
import { canManageProjects, getWorkspaceOr404, listMyWorkspaces } from "@/lib/data/workspaces";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;
  const { profile } = await requireUser();
  const [workspace, workspaces] = await Promise.all([getWorkspaceOr404(workspaceId), listMyWorkspaces()]);
  const [projects, tasks] = await Promise.all([listProjects(workspaceId), listWorkspaceTasks(workspaceId)]);
  const collapsed = (await cookies()).get("sidebar_collapsed")?.value === "1";

  const openTaskCount = tasks.filter((t) => t.assignee_id === profile.id && t.status !== "done").length;
  const sidebarProjects = projects
    .filter((p) => p.status !== "archived")
    .slice(0, 12)
    .map((p) => ({ id: p.id, name: p.name, icon: p.icon, color: p.color }));

  return (
    <AppShell
      workspaces={workspaces}
      current={workspace}
      projects={sidebarProjects}
      profile={profile}
      openTaskCount={openTaskCount}
      canCreateProject={canManageProjects(workspace.role)}
      defaultCollapsed={collapsed}
    >
      {children}
    </AppShell>
  );
}
