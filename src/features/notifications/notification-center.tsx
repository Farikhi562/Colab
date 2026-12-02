"use client";

import * as React from "react";
import { CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Segmented } from "@/components/ui/segmented";
import { createClient } from "@/lib/supabase/client";
import type { AppNotification } from "@/lib/types";
import { useRouter } from "next/navigation";
import { markAllNotificationsReadAction, markNotificationReadAction } from "./actions";
import { NotificationItem } from "./notification-item";
import { NOTIFICATION_COLUMNS } from "./columns";

const PAGE = 30;

export function NotificationCenter({ userId, initial, initialHasMore }: { userId: string; initial: AppNotification[]; initialHasMore: boolean }) {
  const router = useRouter();
  const [items, setItems] = React.useState(initial);
  const [hasMore, setHasMore] = React.useState(initialHasMore);
  const [loading, setLoading] = React.useState(false);
  const [filter, setFilter] = React.useState<"all" | "unread">("all");
  const unread = items.filter((n) => !n.read_at).length;
  const visible = filter === "unread" ? items.filter((n) => !n.read_at) : items;

  async function more() {
    const last = items.at(-1);
    if (!last) return;
    setLoading(true);
    const { data, error } = await createClient()
      .from("notifications")
      .select(NOTIFICATION_COLUMNS)
      .eq("recipient_id", userId)
      .lt("created_at", last.created_at)
      .order("created_at", { ascending: false })
      .limit(PAGE + 1);
    setLoading(false);
    if (error) return void toast.error("Couldn't load more");
    const rows = (data ?? []) as AppNotification[];
    setHasMore(rows.length > PAGE);
    setItems((p) => [...p, ...rows.slice(0, PAGE)]);
  }

  async function open(n: AppNotification) {
    if (!n.read_at) {
      setItems((p) => p.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
      void markNotificationReadAction(n.id);
    }
    if (n.link) router.push(n.link);
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          ariaLabel="Filter notifications"
          value={filter}
          onChange={setFilter}
          options={[{ value: "all", label: "All" }, { value: "unread", label: "Unread", count: unread }]}
        />
        <Button
          variant="outline"
          size="sm"
          disabled={unread === 0}
          onClick={async () => {
            const now = new Date().toISOString();
            setItems((p) => p.map((x) => ({ ...x, read_at: x.read_at ?? now })));
            const res = await markAllNotificationsReadAction();
            if (!res.ok) toast.error(res.error);
            else toast.success("All caught up ✨");
          }}
        >
          <CheckCheck /> Mark all as read
        </Button>
      </div>
      {visible.length === 0 ? (
        <EmptyState emoji="🔕" title={filter === "unread" ? "No unread notifications" : "No notifications yet"} description="Assignments, mentions, comments and deadline reminders will appear here." />
      ) : (
        <div className="rounded-2xl border bg-card p-1.5 shadow-soft">
          {visible.map((n) => <NotificationItem key={n.id} n={n} onOpen={open} />)}
        </div>
      )}
      {hasMore && filter === "all" && (
        <div className="mt-4 flex justify-center"><Button variant="ghost" loading={loading} onClick={more}>Load older</Button></div>
      )}
    </div>
  );
}
