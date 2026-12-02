import { redirect } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { listChannels } from "@/lib/data/chat";

export default async function ChatIndex({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  const channels = await listChannels(workspaceId);
  const target = channels.find((c) => c.is_default) ?? channels[0];
  if (target) redirect(`/w/${workspaceId}/chat/${target.id}`);
  return (
    <div className="grid flex-1 place-items-center p-6">
      <EmptyState emoji="💬" title="Belum ada kanal" description="Jalankan migrasi P02 untuk membuat #general di ruang kerja ini." />
    </div>
  );
}
