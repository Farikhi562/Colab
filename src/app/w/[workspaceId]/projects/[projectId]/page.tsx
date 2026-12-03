import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Building2, CalendarCheck2, CalendarClock, CheckCircle2, CircleDashed, Flag, ListTodo, Tag, Timer, UserRound } from "lucide-react";
import { PageContainer } from "@/components/app-shell/page-header";
import { Panel } from "@/components/dashboard/stat-card";
import { UserAvatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressRing } from "@/components/ui/progress";
import { ActivityFeed } from "@/features/activity/activity-feed";
import { DueChip } from "@/features/tasks/components/task-meta";
import { daysUntil, daysUntilTimestamp, formatDate, formatDateTime } from "@/lib/dates";
import { todayISO } from "@/lib/dates";
import { getProjectOr404, listActivity, listMilestones, listProjectTasks } from "@/lib/data/projects";
import { getWorkspaceOr404, listMembers } from "@/lib/data/workspaces";
import { getProjectChannel } from "@/lib/data/chat";
import { fetchMessages } from "@/lib/chat-queries";
import { createClient } from "@/lib/supabase/server";
import { TASK_PRIORITY, TASK_STATUS } from "@/lib/constants";
import { MessagesSquare } from "lucide-react";
import { ROLE_LABEL } from "@/lib/constants";
import { computeProgress } from "@/lib/progress";
import { sortTasks } from "@/lib/task-sort";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Ringkasan Proyek" };

function Countdown({ label, iso, icon }: { label: string; iso: string | null; icon: React.ReactNode }) {
  const d = iso ? daysUntilTimestamp(iso) : null;
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-background/60 p-3.5">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary [&_svg]:size-5">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-bold">{iso ? formatDateTime(iso) : "Belum diisi"}</p>
      </div>
      {d !== null && (
        <span
          className={cn(
            "shrink-0 rounded-lg px-2 py-1 text-center text-xs font-bold tabular-nums",
            d < 0 ? "bg-muted text-muted-foreground" : d <= 3 ? "bg-rose-50 text-rose-700" : d <= 10 ? "bg-amber-50 text-amber-700" : "bg-accent/60 text-accent-foreground",
          )}
        >
          {d < 0 ? "Ditutup" : d === 0 ? "Hari ini" : `${d} hari lagi`}
        </span>
      )}
    </div>
  );
}

export default async function ProjectOverviewPage({ params }: { params: Promise<{ workspaceId: string; projectId: string }> }) {
  const { workspaceId, projectId } = await params;
  await getWorkspaceOr404(workspaceId);
  const project = await getProjectOr404(workspaceId, projectId);
  const [tasks, milestones, members, activity] = await Promise.all([
    listProjectTasks(projectId),
    listMilestones(projectId),
    listMembers(workspaceId),
    listActivity({ workspaceId, projectId, limit: 8 }),
  ]);
  const today = todayISO();
  const stats = computeProgress(tasks, today);
  const channel = await getProjectChannel(workspaceId, projectId);
  const discussion = channel
    ? (await fetchMessages(await createClient(), channel.id, { limit: 5 })).messages.filter((m) => !m.deleted_at).reverse()
    : [];
  const overdueTasks = sortTasks(tasks.filter((t) => t.status !== "done" && t.due_date && daysUntil(t.due_date, today) < 0), "deadline");
  const byPriority = (["high", "medium", "low"] as const).map((p) => ({ p, n: tasks.filter((t) => t.priority === p && t.status !== "done").length }));
  const memberById = new Map(members.map((m) => [m.user_id, m]));
  const creator = project.created_by ? memberById.get(project.created_by) : undefined;
  const upcoming = sortTasks(tasks.filter((t) => t.status !== "done" && t.due_date), "deadline").slice(0, 5);
  const nextMilestones = milestones.filter((m) => m.status !== "completed").slice(0, 3);
  const base = `/w/${workspaceId}/projects/${projectId}`;

  const workload = members
    .map((m) => {
      const assigned = tasks.filter((t) => t.assignee_id === m.user_id);
      return { member: m, total: assigned.length, done: assigned.filter((t) => t.status === "done").length };
    })
    .sort((a, b) => b.total - a.total);
  const unassigned = tasks.filter((t) => !t.assignee_id && t.status !== "done").length;

  const statItems = [
    { label: "Total tugas", value: stats.total, icon: <ListTodo />, cls: "text-foreground" },
    { label: "Selesai", value: stats.done, icon: <CheckCircle2 />, cls: "text-emerald-600" },
    { label: "Dikerjakan", value: stats.inProgress, icon: <CircleDashed />, cls: "text-primary" },
    { label: "Terlambat", value: stats.overdue, icon: <AlertTriangle />, cls: stats.overdue ? "text-rose-600" : "text-muted-foreground" },
  ];

  return (
    <PageContainer>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          {/* Progress */}
          <section className="flex flex-col gap-5 rounded-2xl border bg-card p-5 shadow-soft sm:flex-row sm:items-center">
            <ProgressRing value={stats.percent} size={96} stroke={9} />
            <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
              {statItems.map((s) => (
                <div key={s.label}>
                  <span className={cn("[&_svg]:size-4", s.cls)}>{s.icon}</span>
                  <p className={cn("mt-1 text-2xl font-extrabold tabular-nums", s.cls)}>{s.value}</p>
                  <p className="text-xs font-semibold text-muted-foreground">{s.label}</p>
                </div>
              ))}
            </div>
          </section>
          {stats.total === 0 && (
            <EmptyState
              compact
              emoji="🧩"
              title="Belum ada tugas"
              description="Progres dihitung dari tugas yang selesai. Pecah proyek jadi tugas-tugas untuk mulai."
              action={<Link href={`${base}/board`} className="text-sm font-semibold text-primary hover:underline">Buka papan tugas →</Link>}
            />
          )}

          {stats.total > 0 && (
            <Panel title="Sebaran tugas" bodyClassName="px-5 pb-5">
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={`${stats.todo} belum, ${stats.inProgress} dikerjakan, ${stats.done} selesai`}>
                {([["todo", stats.todo], ["in_progress", stats.inProgress], ["done", stats.done]] as const).map(([k, n]) =>
                  n > 0 ? <span key={k} className={cn("h-full", TASK_STATUS[k].dot)} style={{ width: `${(n / stats.total) * 100}%` }} /> : null,
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs font-semibold">
                {([["todo", stats.todo], ["in_progress", stats.inProgress], ["done", stats.done]] as const).map(([k, n]) => (
                  <span key={k} className="inline-flex items-center gap-1.5"><span className={cn("size-2 rounded-full", TASK_STATUS[k].dot)} />{TASK_STATUS[k].label} <span className="text-muted-foreground">{n}</span></span>
                ))}
              </div>
              <p className="mt-4 text-xs font-bold uppercase tracking-wider text-muted-foreground">Belum selesai per prioritas</p>
              <div className="mt-2 flex gap-2">
                {byPriority.map(({ p, n }) => (
                  <span key={p} className={cn("rounded-lg px-2.5 py-1 text-xs font-bold ring-1 ring-inset", TASK_PRIORITY[p].className)}>{TASK_PRIORITY[p].label} · {n}</span>
                ))}
              </div>
            </Panel>
          )}

          {overdueTasks.length > 0 && (
            <Panel title={<span className="text-rose-600">Tugas terlambat · {overdueTasks.length}</span>}>
              <ul className="flex flex-col">
                {overdueTasks.slice(0, 6).map((t) => {
                  const a = t.assignee_id ? memberById.get(t.assignee_id) : undefined;
                  return (
                    <li key={t.id}>
                      <Link href={`${base}/board?task=${t.id}`} className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-muted/60">
                        <AlertTriangle className="size-4 shrink-0 text-rose-500" />
                        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{t.title}</span>
                        {a ? <UserAvatar name={a.profile.full_name} src={a.profile.avatar_url} seed={a.user_id} size="xs" /> : <span className="text-xs text-muted-foreground">Belum ada PIC</span>}
                        <DueChip date={t.due_date} status={t.status} today={today} />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}

          {/* Competition info */}
          <Panel title="Info kompetisi" bodyClassName="px-5 pb-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <Countdown label="Tenggat pendaftaran" iso={project.registration_deadline} icon={<CalendarClock />} />
              <Countdown label="Tenggat pengumpulan" iso={project.submission_deadline} icon={<CalendarCheck2 />} />
            </div>
            <dl className="mt-5 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {[
                { icon: <Flag />, label: "Kompetisi", value: project.competition_name },
                { icon: <Tag />, label: "Kategori", value: project.category },
                { icon: <Building2 />, label: "Penyelenggara", value: project.organizer },
                { icon: <UserRound />, label: "Dibuat oleh", value: creator ? `${creator.profile.full_name} · ${formatDate(project.created_at)}` : formatDate(project.created_at) },
              ].map((row) => (
                <div key={row.label} className="flex items-start gap-2.5">
                  <span className="mt-0.5 text-muted-foreground [&_svg]:size-4">{row.icon}</span>
                  <div className="min-w-0">
                    <dt className="text-xs font-semibold text-muted-foreground">{row.label}</dt>
                    <dd className="truncate font-semibold">{row.value || "—"}</dd>
                  </div>
                </div>
              ))}
            </dl>
            {project.description && (
              <p className="mt-5 whitespace-pre-wrap rounded-xl bg-muted/50 p-4 text-sm leading-relaxed text-foreground/85">{project.description}</p>
            )}
            {project.competition_info && (
              <div className="mt-4">
                <h3 className="mb-1 text-xs font-semibold text-muted-foreground">Info lomba & persyaratan</h3>
                <p className="whitespace-pre-wrap break-words rounded-xl bg-muted/50 p-4 text-sm leading-relaxed text-foreground/85">{project.competition_info}</p>
              </div>
            )}
          </Panel>

          {/* Upcoming */}
          <Panel title="Tenggat Mendatang" action={<Link href={`${base}/board`} className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">Board <ArrowRight className="size-3.5" /></Link>}>
            {upcoming.length === 0 && nextMilestones.length === 0 ? (
              <EmptyState compact emoji="📭" title="Tidak ada tenggat dekat" description="Tugas dan milestone bertenggat tampil di sini." className="border-none bg-transparent" />
            ) : (
              <ul className="flex flex-col">
                {nextMilestones.map((m) => (
                  <li key={m.id}>
                    <Link href={`${base}/milestones`} className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-muted/60">
                      <span className="grid size-7 place-items-center rounded-lg bg-primary-soft text-primary"><Flag className="size-3.5" /></span>
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{m.title}</span>
                      <span className="text-xs font-semibold text-muted-foreground">
                        {m.due_date ? (daysUntil(m.due_date, today) < 0 ? <span className="text-rose-600">Terlambat</span> : formatDate(m.due_date, "d MMM")) : "Tanpa tanggal"}
                      </span>
                    </Link>
                  </li>
                ))}
                {upcoming.map((t) => {
                  const a = t.assignee_id ? memberById.get(t.assignee_id) : undefined;
                  return (
                    <li key={t.id} className="flex items-center gap-3 rounded-xl px-2 py-2.5">
                      <span className="grid size-7 place-items-center"><Timer className="size-4 text-muted-foreground" /></span>
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{t.title}</span>
                      {a && <UserAvatar name={a.profile.full_name} src={a.profile.avatar_url} seed={a.user_id} size="xs" />}
                      <DueChip date={t.due_date} status={t.status} today={today} />
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <Panel
            title="Diskusi terbaru"
            action={channel && <Link href={`/w/${workspaceId}/chat/${channel.id}`} className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">#{channel.name} <ArrowRight className="size-3.5" /></Link>}
          >
            {discussion.length === 0 ? (
              <EmptyState compact emoji="💬" title="Belum ada diskusi" description="Bahas proyek ini di kanalnya." className="border-none bg-transparent"
                action={channel && <Link href={`/w/${workspaceId}/chat/${channel.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"><MessagesSquare className="size-4" /> Buka #{channel.name}</Link>} />
            ) : (
              <ul className="flex flex-col">
                {discussion.map((m) => {
                  const s = m.sender_id ? memberById.get(m.sender_id) : undefined;
                  return (
                    <li key={m.id}>
                      <Link href={`/w/${workspaceId}/chat/${m.channel_id}?m=${m.id}`} className="flex gap-2.5 rounded-xl px-2 py-2 transition hover:bg-muted/60">
                        <UserAvatar name={s?.profile.full_name ?? "Mantan anggota"} src={s?.profile.avatar_url} seed={m.sender_id ?? "x"} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline gap-2 text-xs"><span className="font-bold">{s?.profile.full_name ?? "Mantan anggota"}</span><span className="text-muted-foreground">{formatDateTime(m.created_at)}</span></span>
                          <span className="line-clamp-2 text-[13px] text-foreground/80">{m.body}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
          <Panel title="Beban kerja tim">
            <ul className="flex flex-col">
              {workload.map(({ member, total, done }) => (
                <li key={member.user_id} className="flex items-center gap-3 rounded-xl px-2 py-2">
                  <UserAvatar name={member.profile.full_name} src={member.profile.avatar_url} seed={member.user_id} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{member.profile.full_name}</span>
                    <span className="text-xs text-muted-foreground">{ROLE_LABEL[member.role]}</span>
                  </span>
                  <span className="text-right text-xs font-semibold tabular-nums text-muted-foreground">
                    {total === 0 ? "Tidak ada tugas" : <><span className="text-foreground">{done}</span>/{total} selesai</>}
                  </span>
                </li>
              ))}
            </ul>
            {unassigned > 0 && (
              <p className="mx-2 mt-1 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                {unassigned} tugas terbuka belum ada PIC
              </p>
            )}
          </Panel>
          <Panel title="Aktivitas terbaru">
            <ActivityFeed items={activity} members={members} emptyText="Perubahan tugas dan milestone proyek ini tampil di sini." />
          </Panel>
        </div>
      </div>
    </PageContainer>
  );
}
