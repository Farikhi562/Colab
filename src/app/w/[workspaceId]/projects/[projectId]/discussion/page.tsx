import { redirect } from "next/navigation";
import { getProjectChannel } from "@/lib/data/chat";
import { getProjectOr404 } from "@/lib/data/projects";
import { getWorkspaceOr404 } from "@/lib/data/workspaces";

/** The project's discussion lives in its auto-created chat channel. */
export default async function DiscussionPage({ params }: { params: Promise<{ workspaceId: string; projectId: string }> }) {
  const { workspaceId, projectId } = await params;
  await getWorkspaceOr404(workspaceId);
  await getProjectOr404(workspaceId, projectId);
  const channel = await getProjectChannel(workspaceId, projectId);
  redirect(channel ? `/w/${workspaceId}/chat/${channel.id}` : `/w/${workspaceId}/chat`);
}
