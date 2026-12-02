import type { Metadata } from "next";
import { PageContainer, PageHeader } from "@/components/app-shell/page-header";
import { NotificationCenter } from "@/features/notifications/notification-center";
import { NOTIFICATION_COLUMNS } from "@/features/notifications/columns";
import { requireUser } from "@/lib/auth";
import { getWorkspaceOr404 } from "@/lib/data/workspaces";
import { createClient } from "@/lib/supabase/server";
import type { AppNotification } from "@/lib/types";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  await getWorkspaceOr404(workspaceId);
  const { userId } = await requireUser();
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select(NOTIFICATION_COLUMNS)
    .eq("recipient_id", userId)
    .order("created_at", { ascending: false })
    .limit(31);
  const rows = (data ?? []) as AppNotification[];
  return (
    <PageContainer className="max-w-[760px]">
      <PageHeader title="Notifications" description="Everything that needs your attention, across all your workspaces." />
      <NotificationCenter userId={userId} initial={rows.slice(0, 30)} initialHasMore={rows.length > 30} />
    </PageContainer>
  );
}
