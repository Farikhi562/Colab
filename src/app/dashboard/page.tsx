import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { listMyWorkspaces } from "@/lib/data/workspaces";

export const dynamic = "force-dynamic";

/** Sends the user to their last-used workspace, or onboarding if they have none. */
export default async function DashboardRedirect() {
  const workspaces = await listMyWorkspaces();
  if (workspaces.length === 0) redirect("/onboarding");
  const last = (await cookies()).get("last_workspace")?.value;
  const target = workspaces.find((w) => w.id === last) ?? workspaces[0]!;
  redirect(`/w/${target.id}`);
}
