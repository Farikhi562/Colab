"use client";

import * as React from "react";
import { format, isToday, isYesterday, parseISO } from "date-fns";
import "@/lib/date-locale";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { createClient } from "@/lib/supabase/client";
import type { Activity, Member } from "@/lib/types";
import { ACTIVITY_CATEGORIES, ActivityFeed } from "./activity-feed";

type Filter = "all" | keyof typeof ACTIVITY_CATEGORIES;
const PAGE = 30;
const COLUMNS = "id, workspace_id, project_id, actor_id, action, entity_type, entity_id, metadata, created_at";

function dayLabel(iso: string) {
  const d = parseISO(iso);
  if (isToday(d)) return "Hari ini";
  if (isYesterday(d)) return "Kemarin";
  return format(d, "EEEE, d MMMM");
}

export function ActivityView({ workspaceId, members, projects }: { workspaceId: string; members: Member[]; projects: { id: string; name: string; icon: string }[] }) {
  const [filter, setFilter] = React.useState<Filter>("all");
  const [projectId, setProjectId] = React.useState<string>("all");
  const [items, setItems] = React.useState<Activity[] | null>(null);
  const [hasMore, setHasMore] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(false);

  const load = React.useCallback(
    async (before?: string) => {
      setLoading(true);
      let q = createClient()
        .from("activity_log")
        .select(COLUMNS)
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false })
        .limit(PAGE + 1);
      if (filter !== "all") q = q.in("action", [...ACTIVITY_CATEGORIES[filter]]);
      if (projectId !== "all") q = q.eq("project_id", projectId);
      if (before) q = q.lt("created_at", before);
      const { data, error: err } = await q;
      setLoading(false);
      if (err) return setError(true);
      setError(false);
      const rows = (data ?? []) as Activity[];
      setHasMore(rows.length > PAGE);
      setItems((prev) => (before && prev ? [...prev, ...rows.slice(0, PAGE)] : rows.slice(0, PAGE)));
    },
    [workspaceId, filter, projectId],
  );

  React.useEffect(() => {
    setItems(null);
    void load();
  }, [load]);

  const groups = React.useMemo(() => {
    const out: { label: string; items: Activity[] }[] = [];
    for (const a of items ?? []) {
      const label = dayLabel(a.created_at);
      const g = out.at(-1);
      if (g && g.label === label) g.items.push(a);
      else out.push({ label, items: [a] });
    }
    return out;
  }, [items]);

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Segmented
          ariaLabel="Saring aktivitas"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "Semua" },
            { value: "project", label: "Proyek" },
            { value: "task", label: "Tugas" },
            { value: "member", label: "Anggota" },
            { value: "discussion", label: "Diskusi" },
          ]}
        />
        <select
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          aria-label="Saring per proyek"
          className="h-9 rounded-lg border border-input bg-card px-3 text-sm font-medium sm:ml-auto"
        >
          <option value="all">Semua proyek</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.icon} {p.name}</option>)}
        </select>
      </div>

      {error ? (
        <p className="rounded-2xl border bg-card p-6 text-center text-sm text-muted-foreground">
          Gagal memuat aktivitas. <button className="font-semibold text-primary underline" onClick={() => load()}>Coba lagi</button>
        </p>
      ) : items === null ? (
        <div className="flex flex-col gap-2">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-muted" />)}</div>
      ) : items.length === 0 ? (
        <ActivityFeed items={[]} members={members} emptyText="Belum ada apa-apa. Aktivitas tercatat otomatis saat timmu bekerja." />
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map((g) => (
            <section key={g.label} className="rounded-2xl border bg-card p-2 shadow-soft">
              <h2 className="px-3 pt-2 pb-1 text-[12px] font-bold uppercase tracking-wider text-muted-foreground">{g.label}</h2>
              <ActivityFeed items={g.items} members={members} />
            </section>
          ))}
          {hasMore && (
            <div className="flex justify-center">
              <Button variant="ghost" loading={loading} onClick={() => load(items.at(-1)?.created_at)}>Muat aktivitas lama</Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
