"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { format, isSameDay, isToday, isYesterday, parseISO } from "date-fns";
import {
  AlertCircle, ArrowDown, ClipboardCheck, CornerUpLeft, Hash, Info, ListPlus, Loader2, MoreHorizontal, Pencil, RotateCcw,
  Search, SendHorizontal, Trash2, WifiOff, X,
} from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip } from "@/components/ui/tooltip";
import { TASK_STATUS } from "@/lib/constants";
import { fetchMessageById, fetchMessages, fetchMessagesAfter } from "@/lib/chat-queries";
import { createClient } from "@/lib/supabase/client";
import { subscribeAuthed } from "@/lib/supabase/realtime";
import type { Channel, ChatMessage, Member, WorkspaceRole } from "@/lib/types";
import { cn } from "@/lib/utils";
import { deleteMessageAction, editMessageAction, sendMessageAction } from "../actions";
import { ConvertToTaskDialog, type ProjectOption } from "./convert-to-task-dialog";
import { MessageBody } from "./message-body";
import { MentionTextarea, activeMentionIds, mentionsFromIds, type MentionRef } from "./mention-textarea";

const GROUP_WINDOW_MS = 5 * 60 * 1000;
const MAX_LEN = 4000;

interface ChannelViewProps {
  workspaceId: string;
  channel: Channel;
  members: Member[];
  projects: ProjectOption[];
  currentUserId: string;
  role: WorkspaceRole;
  initialMessages: ChatMessage[];
  initialHasOlder: boolean;
  initialHasNewer: boolean;
  anchorId: string | null;
  header: React.ReactNode;
  onOpenSearch: () => void;
  onOpenDetails: () => void;
}

function dayLabel(iso: string) {
  const d = parseISO(iso);
  if (isToday(d)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  return format(d, "EEEE, d MMMM yyyy");
}

function sortMessages(list: ChatMessage[]) {
  return [...list].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}

export function ChannelView({
  workspaceId, channel, members, projects, currentUserId, role, initialMessages, initialHasOlder, initialHasNewer, anchorId,
  header, onOpenSearch, onOpenDetails,
}: ChannelViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const memberById = React.useMemo(() => new Map(members.map((m) => [m.user_id, m])), [members]);
  const isAdmin = role === "owner" || role === "admin";

  const [messages, setMessages] = React.useState<ChatMessage[]>(initialMessages);
  const [hasOlder, setHasOlder] = React.useState(initialHasOlder);
  const [hasNewer] = React.useState(initialHasNewer);
  const [loadingOlder, setLoadingOlder] = React.useState(false);
  const [connection, setConnection] = React.useState<"connecting" | "live" | "offline">("connecting");
  const [unseen, setUnseen] = React.useState(0);
  const [highlight, setHighlight] = React.useState<string | null>(anchorId);

  const [draft, setDraft] = React.useState("");
  const [draftMentions, setDraftMentions] = React.useState<MentionRef[]>([]);
  const [replyTo, setReplyTo] = React.useState<ChatMessage | null>(null);
  const [editing, setEditing] = React.useState<{ id: string; text: string; mentions: MentionRef[] } | null>(null);
  const [deleting, setDeleting] = React.useState<ChatMessage | null>(null);
  const [converting, setConverting] = React.useState<ChatMessage | null>(null);

  const scroller = React.useRef<HTMLDivElement>(null);
  const composer = React.useRef<HTMLTextAreaElement>(null);
  const nearBottom = React.useRef(true);
  const hasNewerRef = React.useRef(hasNewer);
  hasNewerRef.current = hasNewer;
  const lastSeenAt = React.useRef<string | null>(initialMessages.at(-1)?.created_at ?? null);

  const nameOf = React.useCallback(
    (id: string | null) => (id ? (memberById.get(id)?.profile.full_name ?? "Former member") : "Former member"),
    [memberById],
  );

  // ── merge helpers ──────────────────────────────────────────────────────
  const upsert = React.useCallback((incoming: ChatMessage[]) => {
    setMessages((prev) => {
      const map = new Map(prev.map((m) => [m.id, m]));
      for (const m of incoming) map.set(m.id, { ...map.get(m.id), ...m, pending: false, failed: false });
      return sortMessages([...map.values()]);
    });
    const last = incoming.at(-1)?.created_at;
    if (last && (!lastSeenAt.current || last > lastSeenAt.current)) lastSeenAt.current = last;
  }, []);

  const scrollToBottom = React.useCallback((smooth = false) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    setUnseen(0);
  }, []);

  // ── initial positioning ───────────────────────────────────────────────
  React.useLayoutEffect(() => {
    if (anchorId) {
      document.getElementById(`msg-${anchorId}`)?.scrollIntoView({ block: "center" });
      const t = setTimeout(() => setHighlight(null), 2600);
      return () => clearTimeout(t);
    }
    scrollToBottom();
  }, [anchorId, scrollToBottom]);

  // ── realtime (scoped to this channel only) ────────────────────────────
  React.useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    const unsubscribe = subscribeAuthed(
      supabase,
      `chat:${channel.id}`,
      (ch) =>
        ch
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `channel_id=eq.${channel.id}` }, async (payload) => {
            const id = (payload.new as { id: string }).id;
            if (hasNewerRef.current) return; // viewing history; "Jump to latest" will catch up
            const full = await fetchMessageById(supabase, id);
            if (!full || cancelled) return;
            const mine = full.sender_id === currentUserId;
            upsert([full]);
            if (nearBottom.current || mine) requestAnimationFrame(() => scrollToBottom(true));
            else setUnseen((n) => n + 1);
          })
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: `channel_id=eq.${channel.id}` }, async (payload) => {
            const id = (payload.new as { id: string }).id;
            const full = await fetchMessageById(supabase, id);
            if (full && !cancelled) setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...full } : m)));
          }),
      async (status) => {
        if (cancelled) return;
        if (status === "SUBSCRIBED") {
          setConnection("live");
          // Catch up on anything sent while we were disconnected.
          if (lastSeenAt.current && !hasNewerRef.current) {
            try {
              const { messages: missed } = await fetchMessagesAfter(supabase, channel.id, lastSeenAt.current);
              if (missed.length && !cancelled) upsert(missed);
            } catch {
              /* next event will retry */
            }
          }
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setConnection("offline");
        }
      },
    );
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [channel.id, currentUserId, upsert, scrollToBottom]);

  // ── paging ────────────────────────────────────────────────────────────
  async function loadOlder() {
    const oldest = messages.find((m) => !m.pending);
    if (!oldest || loadingOlder) return;
    setLoadingOlder(true);
    const el = scroller.current;
    const prevHeight = el?.scrollHeight ?? 0;
    try {
      const res = await fetchMessages(createClient(), channel.id, { before: oldest.created_at });
      setHasOlder(res.hasOlder);
      upsert(res.messages);
      requestAnimationFrame(() => {
        if (el) el.scrollTop = el.scrollHeight - prevHeight + el.scrollTop;
      });
    } catch {
      toast.error("Couldn't load older messages");
    } finally {
      setLoadingOlder(false);
    }
  }

  function jumpToLatest() {
    if (hasNewer) {
      router.replace(pathname);
      router.refresh();
      return;
    }
    scrollToBottom(true);
  }

  function onScroll() {
    const el = scroller.current;
    if (!el) return;
    nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
    if (nearBottom.current) setUnseen(0);
    if (el.scrollTop < 80 && hasOlder && !loadingOlder) void loadOlder();
  }

  function goToMessage(id: string) {
    const el = document.getElementById(`msg-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlight(id);
      setTimeout(() => setHighlight(null), 2200);
    } else {
      router.push(`${pathname}?m=${id}`);
    }
  }

  // ── sending ───────────────────────────────────────────────────────────
  async function deliver(temp: ChatMessage) {
    const res = await sendMessageAction({
      channelId: channel.id,
      body: temp.body,
      replyToId: temp.reply_to_id,
      mentionIds: temp.mentions,
    });
    if (!res.ok) {
      setMessages((prev) => prev.map((m) => (m.id === temp.id ? { ...m, pending: false, failed: true } : m)));
      toast.error(res.error, { description: "Your message wasn't sent. You can retry it." });
      return;
    }
    setMessages((prev) => sortMessages([...prev.filter((m) => m.id !== temp.id && m.id !== res.data.id), res.data]));
    if (!lastSeenAt.current || res.data.created_at > lastSeenAt.current) lastSeenAt.current = res.data.created_at;
  }

  function send() {
    const body = draft.trim();
    if (!body || body.length > MAX_LEN) return;
    const temp: ChatMessage = {
      id: `temp-${crypto.randomUUID()}`,
      channel_id: channel.id,
      workspace_id: workspaceId,
      sender_id: currentUserId,
      body,
      reply_to_id: replyTo?.id ?? null,
      edited_at: null,
      deleted_at: null,
      created_at: new Date().toISOString(),
      mentions: activeMentionIds(body, draftMentions),
      reply: replyTo ? { id: replyTo.id, sender_id: replyTo.sender_id, body: replyTo.body, deleted: false } : null,
      tasks: [],
      pending: true,
    };
    setMessages((prev) => [...prev, temp]);
    setDraft("");
    setDraftMentions([]);
    setReplyTo(null);
    requestAnimationFrame(() => scrollToBottom(true));
    void deliver(temp);
  }

  function retry(m: ChatMessage) {
    setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, pending: true, failed: false } : x)));
    void deliver(m);
  }

  async function saveEdit() {
    if (!editing) return;
    const body = editing.text.trim();
    const original = messages.find((m) => m.id === editing.id);
    if (!original) return setEditing(null);
    if (!body || body === original.body) return setEditing(null);
    const mentionIds = activeMentionIds(body, editing.mentions);
    setMessages((prev) => prev.map((m) => (m.id === editing.id ? { ...m, body, mentions: mentionIds, edited_at: new Date().toISOString() } : m)));
    setEditing(null);
    const res = await editMessageAction({ messageId: original.id, body, mentionIds });
    if (!res.ok) {
      toast.error(res.error);
      setMessages((prev) => prev.map((m) => (m.id === original.id ? original : m)));
    } else {
      setMessages((prev) => prev.map((m) => (m.id === original.id ? { ...m, ...res.data } : m)));
    }
  }

  // ── render ────────────────────────────────────────────────────────────
  const tooLong = draft.length > MAX_LEN;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Header */}
      <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-card/70 px-3 backdrop-blur sm:px-5">
        <div className="min-w-0 flex-1">{header}</div>
        {connection === "offline" && (
          <Tooltip content="Realtime disconnected. Retrying… New messages appear after reconnecting.">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
              <WifiOff className="size-3.5" /> <span className="hidden sm:inline">Reconnecting</span>
            </span>
          </Tooltip>
        )}
        <Tooltip content="Search messages (Ctrl+Shift+F)">
          <Button variant="ghost" size="icon-sm" onClick={onOpenSearch} aria-label="Search messages"><Search /></Button>
        </Tooltip>
        <Tooltip content="Channel details">
          <Button variant="ghost" size="icon-sm" onClick={onOpenDetails} aria-label="Channel details"><Info /></Button>
        </Tooltip>
      </header>

      {/* Messages */}
      <div className="relative min-h-0 flex-1">
        <div ref={scroller} onScroll={onScroll} className="scrollbar-thin h-full overflow-y-auto overscroll-contain px-3 py-4 sm:px-6" role="log" aria-live="polite" aria-label={`Messages in #${channel.name}`}>
          {hasOlder ? (
            <div className="flex justify-center pb-3">
              <Button variant="ghost" size="sm" onClick={loadOlder} loading={loadingOlder}>Load older messages</Button>
            </div>
          ) : (
            <ChannelIntro channel={channel} />
          )}
          {loadingOlder && <div className="flex flex-col gap-3 pb-3"><Skeleton className="h-12 w-2/3 rounded-2xl" /><Skeleton className="h-10 w-1/2 rounded-2xl" /></div>}

          {messages.length === 0 && !hasOlder && (
            <EmptyState compact emoji="💬" title="Belum ada pesan" description={`Be the first to say hi in #${channel.name}. Use @ to mention a teammate.`} className="mt-2 border-none bg-transparent" />
          )}

          <ol className="flex flex-col">
            {messages.map((m, i) => {
              const prev = messages[i - 1];
              const newDay = !prev || !isSameDay(parseISO(prev.created_at), parseISO(m.created_at));
              const grouped =
                !newDay && prev && prev.sender_id === m.sender_id && !m.reply && !prev.deleted_at &&
                parseISO(m.created_at).getTime() - parseISO(prev.created_at).getTime() < GROUP_WINDOW_MS;
              return (
                <React.Fragment key={m.id}>
                  {newDay && (
                    <li className="my-4 flex items-center gap-3" aria-label={dayLabel(m.created_at)}>
                      <span className="h-px flex-1 bg-border" />
                      <span className="rounded-full bg-muted px-3 py-0.5 text-xs font-semibold text-muted-foreground">{dayLabel(m.created_at)}</span>
                      <span className="h-px flex-1 bg-border" />
                    </li>
                  )}
                  <MessageItem
                    m={m}
                    grouped={Boolean(grouped)}
                    mine={m.sender_id === currentUserId}
                    canModerate={isAdmin}
                    highlighted={highlight === m.id}
                    memberById={memberById}
                    nameOf={nameOf}
                    currentUserId={currentUserId}
                    workspaceId={workspaceId}
                    editing={editing?.id === m.id ? editing : null}
                    members={members}
                    onEditChange={(text, mentions) => setEditing((e) => (e ? { ...e, text, mentions } : e))}
                    onEditSave={saveEdit}
                    onEditCancel={() => setEditing(null)}
                    onReply={() => {
                      setReplyTo(m);
                      composer.current?.focus();
                    }}
                    onEdit={() => setEditing({ id: m.id, text: m.body, mentions: mentionsFromIds(m.mentions, members) })}
                    onDelete={() => setDeleting(m)}
                    onConvert={() => setConverting(m)}
                    onJump={goToMessage}
                    onRetry={() => retry(m)}
                    onDiscard={() => setMessages((p) => p.filter((x) => x.id !== m.id))}
                  />
                </React.Fragment>
              );
            })}
          </ol>
        </div>

        {(unseen > 0 || hasNewer) && (
          <button
            onClick={jumpToLatest}
            className="absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-foreground px-3.5 py-1.5 text-xs font-bold text-background shadow-lift animate-pop"
          >
            <ArrowDown className="size-3.5" /> {hasNewer ? "Jump to latest" : `${unseen} new message${unseen > 1 ? "s" : ""}`}
          </button>
        )}
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t bg-card/70 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
        {replyTo && (
          <div className="mb-2 flex items-center gap-2 rounded-xl bg-primary-soft/70 px-3 py-2 text-[13px] animate-fade-up">
            <CornerUpLeft className="size-4 shrink-0 text-primary" />
            <span className="min-w-0 flex-1 truncate">
              Replying to <span className="font-bold">{nameOf(replyTo.sender_id)}</span>
              <span className="text-muted-foreground"> · {replyTo.body}</span>
            </span>
            <button onClick={() => setReplyTo(null)} className="rounded p-0.5 text-muted-foreground hover:text-foreground" aria-label="Cancel reply"><X className="size-4" /></button>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className={cn(
            "flex items-end gap-2 rounded-2xl border bg-card px-3 py-2 shadow-soft transition focus-within:border-primary/50 focus-within:shadow-ring",
            tooLong && "border-destructive",
          )}
        >
          <MentionTextarea
            ref={composer}
            value={draft}
            onValueChange={setDraft}
            members={members}
            mentions={draftMentions}
            onMentionsChange={setDraftMentions}
            onSubmit={send}
            onKeyDown={(e) => {
              if (e.key === "Escape" && replyTo) setReplyTo(null);
            }}
            placeholder={`Message #${channel.name}  ·  @ to mention`}
            aria-label={`Message #${channel.name}`}
            className="py-1.5"
          />
          <Button type="submit" size="icon-sm" className="mb-0.5 size-9 rounded-xl" disabled={!draft.trim() || tooLong} aria-label="Send message">
            <SendHorizontal />
          </Button>
        </form>
        <p className="mt-1.5 hidden justify-between px-1 text-[11px] text-muted-foreground sm:flex">
          <span><kbd className="font-sans font-semibold">Enter</kbd> to send · <kbd className="font-sans font-semibold">Shift + Enter</kbd> for a new line</span>
          {draft.length > MAX_LEN - 300 && <span className={cn(tooLong && "font-bold text-destructive")}>{draft.length}/{MAX_LEN}</span>}
        </p>
      </div>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete message?"
        description="It will be replaced with “This message was deleted” for everyone."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          const target = deleting;
          setMessages((p) => p.map((m) => (m.id === target.id ? { ...m, body: "", deleted_at: new Date().toISOString(), mentions: [] } : m)));
          setDeleting(null);
          const res = await deleteMessageAction(target.id);
          if (!res.ok) {
            toast.error(res.error);
            setMessages((p) => p.map((m) => (m.id === target.id ? target : m)));
          }
        }}
      />
      <ConvertToTaskDialog
        workspaceId={workspaceId}
        channel={channel}
        message={converting}
        senderName={nameOf(converting?.sender_id ?? null)}
        members={members}
        projects={projects}
        onOpenChange={(o) => !o && setConverting(null)}
        onCreated={(task) =>
          setMessages((p) => p.map((m) => (m.id === task.source_message_id ? { ...m, tasks: [...m.tasks, { id: task.id, title: task.title, project_id: task.project_id, status: task.status }] } : m)))
        }
      />
    </div>
  );
}

function ChannelIntro({ channel }: { channel: Channel }) {
  return (
    <div className="mb-4 px-1 pt-6">
      <span className="grid size-12 place-items-center rounded-2xl bg-primary-soft text-primary"><Hash className="size-6" /></span>
      <h2 className="mt-3 text-xl font-extrabold tracking-tight">Welcome to #{channel.name}</h2>
      <p className="mt-1 max-w-lg text-sm text-muted-foreground">
        {channel.description || "This is the very beginning of the conversation."}
      </p>
    </div>
  );
}

interface MessageItemProps {
  m: ChatMessage;
  grouped: boolean;
  mine: boolean;
  canModerate: boolean;
  highlighted: boolean;
  memberById: Map<string, Member>;
  nameOf: (id: string | null) => string;
  currentUserId: string;
  workspaceId: string;
  members: Member[];
  editing: { id: string; text: string; mentions: MentionRef[] } | null;
  onEditChange: (text: string, mentions: MentionRef[]) => void;
  onEditSave: () => void;
  onEditCancel: () => void;
  onReply: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onConvert: () => void;
  onJump: (id: string) => void;
  onRetry: () => void;
  onDiscard: () => void;
}

function MessageItem({
  m, grouped, mine, canModerate, highlighted, memberById, nameOf, currentUserId, workspaceId, members, editing,
  onEditChange, onEditSave, onEditCancel, onReply, onEdit, onDelete, onConvert, onJump, onRetry, onDiscard,
}: MessageItemProps) {
  const sender = m.sender_id ? memberById.get(m.sender_id) : undefined;
  const deleted = Boolean(m.deleted_at);
  const time = format(parseISO(m.created_at), "HH:mm");
  const temp = m.id.startsWith("temp-");
  const mentionsMe = m.mentions.includes(currentUserId);

  return (
    <li
      id={`msg-${m.id}`}
      className={cn(
        "group relative flex gap-2.5 rounded-xl px-1 transition-colors duration-700",
        grouped ? "mt-0.5" : "mt-3",
        mine && "flex-row-reverse",
        highlighted && "bg-amber-100/70",
      )}
    >
      <div className="w-9 shrink-0">
        {!grouped && !mine && <UserAvatar name={nameOf(m.sender_id)} src={sender?.profile.avatar_url} seed={m.sender_id ?? "x"} size="md" />}
      </div>

      <div className={cn("flex min-w-0 max-w-[min(640px,85%)] flex-col", mine ? "items-end" : "items-start")}>
        {!grouped && (
          <div className={cn("mb-1 flex items-baseline gap-2 px-1", mine && "flex-row-reverse")}>
            <span className="text-[13px] font-bold">{mine ? "You" : nameOf(m.sender_id)}</span>
            <time dateTime={m.created_at} title={format(parseISO(m.created_at), "EEEE, d MMM yyyy HH:mm")} className="text-[11px] text-muted-foreground">{time}</time>
          </div>
        )}

        {m.reply && (
          <button
            onClick={() => !m.reply!.deleted && onJump(m.reply!.id)}
            disabled={m.reply.deleted}
            className={cn(
              "mb-1 flex max-w-full items-center gap-1.5 rounded-lg border-l-[3px] border-primary/40 bg-muted/70 px-2.5 py-1 text-left text-xs transition",
              !m.reply.deleted && "hover:bg-muted",
            )}
            aria-label={m.reply.deleted ? "Original message was deleted" : `Go to replied message from ${nameOf(m.reply.sender_id)}`}
          >
            <CornerUpLeft className="size-3 shrink-0 text-primary" />
            {m.reply.deleted ? (
              <span className="italic text-muted-foreground">Original message was deleted</span>
            ) : (
              <span className="min-w-0 truncate">
                <span className="font-bold">{nameOf(m.reply.sender_id)}</span> <span className="text-muted-foreground">{m.reply.body}</span>
              </span>
            )}
          </button>
        )}

        {editing ? (
          <div className="w-[min(560px,75vw)] rounded-2xl border border-primary/40 bg-card p-2 shadow-ring">
            <MentionTextarea
              value={editing.text}
              onValueChange={(t) => onEditChange(t, editing.mentions)}
              members={members}
              mentions={editing.mentions}
              onMentionsChange={(ms) => onEditChange(editing.text, ms)}
              onSubmit={onEditSave}
              onKeyDown={(e) => e.key === "Escape" && onEditCancel()}
              autoFocus
              aria-label="Edit message"
              className="px-1"
            />
            <div className="mt-2 flex items-center justify-end gap-2 text-xs">
              <span className="mr-auto text-muted-foreground">Esc to cancel · Enter to save</span>
              <Button size="sm" variant="ghost" onClick={onEditCancel}>Cancel</Button>
              <Button size="sm" onClick={onEditSave}>Save</Button>
            </div>
          </div>
        ) : (
          <div
            className={cn(
              "relative rounded-2xl px-3.5 py-2",
              deleted
                ? "border border-dashed bg-transparent text-muted-foreground"
                : mine
                  ? "rounded-tr-md bg-primary text-primary-foreground shadow-[0_2px_10px_-4px_rgb(107_90_227/0.5)] [&_a]:text-white [&_span.bg-primary\\/10]:bg-white/20 [&_span.bg-primary\\/10]:text-white"
                  : cn("rounded-tl-md border bg-card shadow-soft", mentionsMe && "border-amber-300 bg-amber-50/60"),
              grouped && (mine ? "rounded-tr-2xl" : "rounded-tl-2xl"),
              m.pending && "opacity-70",
              m.failed && "bg-destructive/90",
            )}
          >
            {deleted ? (
              <p className="text-sm italic">This message was deleted</p>
            ) : (
              <MessageBody body={m.body} mentionIds={m.mentions} members={memberById} currentUserId={currentUserId} />
            )}
            {(m.edited_at && !deleted) || grouped ? (
              <span className={cn("mt-0.5 block text-right text-[10px]", mine ? "text-white/70" : "text-muted-foreground")}>
                {[m.edited_at && !deleted ? "edited" : null, grouped ? time : null].filter(Boolean).join(" · ")}
              </span>
            ) : null}
          </div>
        )}

        {m.pending && <span className="mt-1 inline-flex items-center gap-1 px-1 text-[11px] text-muted-foreground"><Loader2 className="size-3 animate-spin" /> Sending…</span>}
        {m.failed && (
          <span className="mt-1 inline-flex items-center gap-2 px-1 text-[11px] font-semibold text-destructive">
            <AlertCircle className="size-3.5" /> Not sent
            <button onClick={onRetry} className="inline-flex items-center gap-0.5 underline"><RotateCcw className="size-3" /> Retry</button>
            <button onClick={onDiscard} className="underline">Discard</button>
          </span>
        )}

        {m.tasks.length > 0 && (
          <div className={cn("mt-1.5 flex flex-wrap gap-1.5", mine && "justify-end")}>
            {m.tasks.map((t) => (
              <Link
                key={t.id}
                href={`/w/${workspaceId}/projects/${t.project_id}/board?task=${t.id}`}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
              >
                <ClipboardCheck className="size-3.5 shrink-0" />
                <span className="truncate">Task: {t.title}</span>
                <span className="shrink-0 font-medium text-emerald-700/80">· {TASK_STATUS[t.status].label}</span>
              </Link>
            ))}
          </div>
        )}
      </div>

      {!deleted && !temp && !editing && (
        <div
          className={cn(
            "absolute -top-3 z-10 flex items-center gap-0.5 rounded-lg border bg-card p-0.5 opacity-0 shadow-soft transition group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 [@media(hover:none)]:static [@media(hover:none)]:self-center [@media(hover:none)]:border-none [@media(hover:none)]:shadow-none",
            mine ? "left-12" : "right-2",
          )}
        >
          <Tooltip content="Reply">
            <Button variant="ghost" size="icon-sm" className="size-7" onClick={onReply} aria-label="Reply"><CornerUpLeft /></Button>
          </Tooltip>
          <Tooltip content="Create task">
            <Button variant="ghost" size="icon-sm" className="size-7 [@media(hover:none)]:hidden" onClick={onConvert} aria-label="Create task from message"><ListPlus /></Button>
          </Tooltip>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" className="size-7" aria-label="More message actions"><MoreHorizontal /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align={mine ? "start" : "end"}>
              <DropdownMenuItem onSelect={onReply}><CornerUpLeft /> Reply</DropdownMenuItem>
              <DropdownMenuItem onSelect={onConvert}><ListPlus /> Create task</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigator.clipboard?.writeText(m.body).then(() => toast.success("Copied"))}>
                <ClipboardCheck /> Copy text
              </DropdownMenuItem>
              {(mine || canModerate) && <DropdownMenuSeparator />}
              {mine && <DropdownMenuItem onSelect={onEdit}><Pencil /> Edit</DropdownMenuItem>}
              {(mine || canModerate) && <DropdownMenuItem destructive onSelect={onDelete}><Trash2 /> Delete</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </li>
  );
}
