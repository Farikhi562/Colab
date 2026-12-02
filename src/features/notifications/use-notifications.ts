"use client";

import { notificationText } from "@/lib/localize";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { subscribeAuthed } from "@/lib/supabase/realtime";
import type { AppNotification } from "@/lib/types";
import { NOTIFICATION_COLUMNS } from "./columns";
import { markAllNotificationsReadAction, markNotificationReadAction } from "./actions";


/** Live notifications for the signed-in user (subscription filtered to their own rows). */
export function useNotifications(userId: string, limit = 15) {
  const router = useRouter();
  const [items, setItems] = React.useState<AppNotification[] | null>(null);
  const [unread, setUnread] = React.useState(0);
  const [error, setError] = React.useState(false);

  const load = React.useCallback(async () => {
    const supabase = createClient();
    const [list, count] = await Promise.all([
      supabase.from("notifications").select(NOTIFICATION_COLUMNS).eq("recipient_id", userId).order("created_at", { ascending: false }).limit(limit),
      supabase.from("notifications").select("id", { count: "exact", head: true }).eq("recipient_id", userId).is("read_at", null),
    ]);
    if (list.error) {
      setError(true);
      return;
    }
    setError(false);
    setItems((list.data ?? []) as AppNotification[]);
    setUnread(count.count ?? 0);
  }, [userId, limit]);

  React.useEffect(() => {
    void load();
    return subscribeAuthed(createClient(), `notifications:${userId}`, (ch) =>
      ch
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `recipient_id=eq.${userId}` }, (payload) => {
          const n = payload.new as AppNotification;
          setItems((prev) => (prev ? [n, ...prev.filter((x) => x.id !== n.id)].slice(0, limit) : prev));
          setUnread((c) => c + 1);
          toast(notificationText(n.title), { description: n.body ? notificationText(n.body) : undefined, action: n.link ? { label: "Buka", onClick: () => router.push(n.link!) } : undefined });
        })
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "notifications", filter: `recipient_id=eq.${userId}` }, () => void load()),
    );
  }, [userId, limit, load, router]);

  const markRead = React.useCallback(async (n: AppNotification) => {
    if (n.read_at) return;
    setItems((prev) => prev?.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)) ?? prev);
    setUnread((c) => Math.max(0, c - 1));
    const res = await markNotificationReadAction(n.id);
    if (!res.ok) void load();
  }, [load]);

  const markAll = React.useCallback(async () => {
    const now = new Date().toISOString();
    setItems((prev) => prev?.map((x) => ({ ...x, read_at: x.read_at ?? now })) ?? prev);
    setUnread(0);
    const res = await markAllNotificationsReadAction();
    if (!res.ok) {
      toast.error(res.error);
      void load();
    }
  }, [load]);

  const open = React.useCallback(
    async (n: AppNotification) => {
      void markRead(n);
      if (n.link) router.push(n.link);
    },
    [markRead, router],
  );

  return { items, unread, error, reload: load, markRead, markAll, open };
}

type NotificationsState = ReturnType<typeof useNotifications>;
const NotificationsContext = React.createContext<NotificationsState | null>(null);

/** One subscription per app shell, shared by every bell on the page. */
export function NotificationsProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const state = useNotifications(userId, 12);
  return React.createElement(NotificationsContext.Provider, { value: state }, children);
}

export function useNotificationsContext() {
  const ctx = React.useContext(NotificationsContext);
  if (!ctx) throw new Error("useNotificationsContext must be used inside NotificationsProvider");
  return ctx;
}
