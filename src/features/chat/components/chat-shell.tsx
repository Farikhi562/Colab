"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import "@/lib/date-locale";
import { FolderKanban, Hash, Megaphone, Plus, Search } from "lucide-react";
import { UserAvatar } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Segmented } from "@/components/ui/segmented";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Tooltip } from "@/components/ui/tooltip";
import type { Channel, Member, MessageSearchResult } from "@/lib/types";
import { cn } from "@/lib/utils";
import { searchMessagesAction } from "../actions";
import { ChannelDialog } from "./channel-dialog";

interface ChatContextValue {
  openSearch: () => void;
  openChannels: () => void;
}
const ChatContext = React.createContext<ChatContextValue>({ openSearch: () => {}, openChannels: () => {} });
export const useChat = () => React.useContext(ChatContext);

interface ChatShellProps {
  workspaceId: string;
  workspaceName: string;
  channels: Channel[];
  projectNames: Record<string, { name: string; icon: string }>;
  members: Member[];
  canManage: boolean;
  children: React.ReactNode;
}

export function ChatShell({ workspaceId, workspaceName, channels, projectNames, members, canManage, children }: ChatShellProps) {
  const params = useParams<{ channelId?: string }>();
  const [mobileList, setMobileList] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [createOpen, setCreateOpen] = React.useState(false);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  React.useEffect(() => setMobileList(false), [params.channelId]);

  const list = (
    <ChannelList
      workspaceId={workspaceId}
      workspaceName={workspaceName}
      channels={channels}
      projectNames={projectNames}
      activeId={params.channelId}
      canManage={canManage}
      onCreate={() => setCreateOpen(true)}
      onSearch={() => setSearchOpen(true)}
    />
  );

  return (
    <ChatContext.Provider value={{ openSearch: () => setSearchOpen(true), openChannels: () => setMobileList(true) }}>
      <div className="flex h-[calc(100dvh-3.5rem)] min-h-0 md:h-dvh">
        <aside className="hidden w-[248px] shrink-0 border-r bg-card/40 lg:block" aria-label="Kanal">{list}</aside>
        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      </div>
      <Sheet open={mobileList} onOpenChange={setMobileList}>
        <SheetContent side="left" className="p-0" aria-describedby={undefined} hideClose>
          <SheetTitle className="sr-only">Kanal</SheetTitle>
          {list}
        </SheetContent>
      </Sheet>
      <SearchDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        workspaceId={workspaceId}
        channelId={params.channelId}
        channels={channels}
        members={members}
      />
      {canManage && <ChannelDialog workspaceId={workspaceId} open={createOpen} onOpenChange={setCreateOpen} />}
    </ChatContext.Provider>
  );
}

function ChannelList({
  workspaceId, workspaceName, channels, projectNames, activeId, canManage, onCreate, onSearch,
}: {
  workspaceId: string;
  workspaceName: string;
  channels: Channel[];
  projectNames: Record<string, { name: string; icon: string }>;
  activeId?: string;
  canManage: boolean;
  onCreate: () => void;
  onSearch: () => void;
}) {
  const workspaceChannels = channels.filter((c) => !c.project_id);
  const projectChannels = channels.filter((c) => c.project_id);
  const item = (c: Channel) => {
    const active = c.id === activeId;
    const Icon = c.name === "announcements" ? Megaphone : Hash;
    return (
      <Link
        key={c.id}
        href={`/w/${workspaceId}/chat/${c.id}`}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm font-semibold transition-colors",
          active ? "bg-primary-soft text-primary" : "text-foreground/70 hover:bg-muted hover:text-foreground",
        )}
      >
        {c.project_id ? (
          <span className="grid size-5 place-items-center text-sm" aria-hidden>{projectNames[c.project_id]?.icon ?? "📁"}</span>
        ) : (
          <Icon className={cn("size-4 shrink-0", active ? "text-primary" : "text-muted-foreground")} />
        )}
        <span className="truncate">{c.name}</span>
      </Link>
    );
  };
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Obrolan tim</p>
          <p className="truncate text-sm font-bold">{workspaceName}</p>
        </div>
        <Tooltip content="Cari (Ctrl+Shift+F)">
          <button onClick={onSearch} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Cari pesan">
            <Search className="size-4" />
          </button>
        </Tooltip>
      </div>
      <nav className="scrollbar-thin flex-1 overflow-y-auto p-3" aria-label="Daftar kanal">
        <div className="mb-1.5 flex items-center justify-between px-2.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground/80">Kanal</span>
          {canManage && (
            <Tooltip content="Kanal baru">
              <button onClick={onCreate} className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Kanal baru">
                <Plus className="size-3.5" />
              </button>
            </Tooltip>
          )}
        </div>
        <div className="flex flex-col gap-0.5">{workspaceChannels.map(item)}</div>
        <div className="mt-5 mb-1.5 flex items-center gap-1.5 px-2.5">
          <FolderKanban className="size-3.5 text-muted-foreground/80" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground/80">Kanal proyek</span>
        </div>
        <div className="flex flex-col gap-0.5">
          {projectChannels.length === 0 ? (
            <p className="px-2.5 text-[13px] text-muted-foreground">Dibuat otomatis untuk setiap proyek.</p>
          ) : (
            projectChannels.map(item)
          )}
        </div>
      </nav>
    </div>
  );
}

function SearchDialog({
  open, onOpenChange, workspaceId, channelId, channels, members,
}: { open: boolean; onOpenChange: (o: boolean) => void; workspaceId: string; channelId?: string; channels: Channel[]; members: Member[] }) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [scope, setScope] = React.useState<"all" | "channel">("all");
  const [results, setResults] = React.useState<MessageSearchResult[] | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const memberById = React.useMemo(() => new Map(members.map((m) => [m.user_id, m])), [members]);
  const current = channels.find((c) => c.id === channelId);

  React.useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      setError(null);
      return;
    }
    setLoading(true);
    const t = setTimeout(async () => {
      const res = await searchMessagesAction({ workspaceId, query: q, channelId: scope === "channel" ? channelId : null });
      setLoading(false);
      if (!res.ok) {
        setError(res.error);
        setResults([]);
      } else {
        setError(null);
        setResults(res.data);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [query, scope, workspaceId, channelId]);

  function highlight(body: string) {
    const q = query.trim();
    const idx = body.toLowerCase().indexOf(q.toLowerCase());
    if (idx < 0) return body.slice(0, 160);
    const start = Math.max(0, idx - 50);
    return (
      <>
        {start > 0 && "…"}
        {body.slice(start, idx)}
        <mark className="rounded bg-amber-200/80 px-0.5 text-foreground">{body.slice(idx, idx + q.length)}</mark>
        {body.slice(idx + q.length, idx + q.length + 100)}
      </>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl" aria-describedby="search-desc">
        <DialogTitle className="sr-only">Cari pesan</DialogTitle>
        <DialogDescription id="search-desc" className="sr-only">Cari pesan di ruang kerja ini</DialogDescription>
        <div className="flex items-center gap-2 border-b px-4 py-3 pr-12">
          <Search className="size-4 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari pesan…"
            aria-label="Cari pesan"
            className="h-9 flex-1 bg-transparent text-[15px] outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
          />
        </div>
        {current && (
          <div className="border-b px-4 py-2">
            <Segmented
              ariaLabel="Cakupan pencarian"
              value={scope}
              onChange={setScope}
              options={[{ value: "all", label: "Semua kanal" }, { value: "channel", label: `#${current.name}` }]}
            />
          </div>
        )}
        <div className="scrollbar-thin max-h-[60dvh] min-h-[180px] overflow-y-auto p-2">
          {query.trim().length < 2 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">Ketik minimal 2 karakter untuk mencari 🔎</p>
          ) : loading && !results ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">Mencari…</p>
          ) : error ? (
            <p className="px-3 py-8 text-center text-sm text-destructive">{error}</p>
          ) : results && results.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">Tidak ada pesan yang cocok dengan “{query.trim()}”.</p>
          ) : (
            <ul aria-label="Hasil pencarian">
              {results?.map((r) => {
                const sender = r.sender_id ? memberById.get(r.sender_id) : undefined;
                return (
                  <li key={r.id}>
                    <button
                      onClick={() => {
                        onOpenChange(false);
                        router.push(`/w/${workspaceId}/chat/${r.channel_id}?m=${r.id}`);
                      }}
                      className="flex w-full gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-muted"
                    >
                      <UserAvatar name={sender?.profile.full_name ?? "Mantan anggota"} src={sender?.profile.avatar_url} seed={r.sender_id ?? "x"} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-baseline gap-x-2 text-xs">
                          <span className="font-bold text-foreground">{sender?.profile.full_name ?? "Mantan anggota"}</span>
                          <span className="font-semibold text-primary">#{r.channel_name}</span>
                          <span className="text-muted-foreground">{format(parseISO(r.created_at), "d MMM yyyy, HH:mm")}</span>
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-sm text-foreground/85">{highlight(r.body)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
