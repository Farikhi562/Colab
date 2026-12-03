import { OnboardingChecklist } from "@/features/guide/checklist";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarClock, Flag, ListTodo, MessagesSquare, Plus } from "lucide-react";
import { PageContainer } from "@/components/app-shell/page-header";
import { Panel } from "@/components/dashboard/stat-card";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { IconTile } from "@/components/ui/icon-picker";
import { Progress } from "@/components/ui/progress";
import { ActivityFeed } from "@/features/activity/activity-feed";
import { ProjectCard } from "@/features/projects/components/project-card";
import { DueChip, PriorityBadge } from "@/features/tasks/components/task-meta";
import { JoinedToast } from "@/features/workspace/components/joined-toast";
import { requireUser } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/constants";
import { daysUntil, daysUntilTimestamp, formatDate, todayISO } from "@/lib/dates";
import { listActivity, listProjects, listWorkspaceTasks } from "@/lib/data/projects";
import { canManageProjects, getWorkspaceOr404, listMembers } from "@/lib/data/workspaces";
import { computeProgress } from "@/lib/progress";
import { createClient } from "@/lib/supabase/server";
import { sortTasks } from "@/lib/task-sort";
import { cn, firstName } from "@/lib/utils";

export const metadata: Metadata = { title: "Ringkasan" };

type Deadline = { key: string; when: number; label: string; title: string; sub: string; href: string; icon: React.ReactNode; tone: string };

export default async function OverviewPage({
  params, searchParams,
}: { params: Promise<{ workspaceId: string }>; searchParams: Promise<{ joined?: string }> }) {
  const { workspaceId } = await params;
  const { joined } = await searchParams;
  const { profile } = await requireUser();
  const workspace = await getWorkspaceOr404(workspaceId);
  const supabase = await createClient();
  const [projects, tasks, members, activity] = await Promise.all([
    listProjects(workspaceId),
    listWorkspaceTasks(workspaceId),
    listMembers(workspaceId),
    listActivity({ workspaceId, limit: 8 }),
  ]);
  const milestonesRes = projects.length
    ? await supabase
        .from("project_milestones")
        .select("id, title, due_date, status, project_id")
        .in("project_id", projects.map((p) => p.id))
        .neq("status", "completed")
        .not("due_date", "is", null)
        .order("due_date", { ascending: true })
        .limit(20)
    : { data: [] };

  const firstMessage = await supabase.from("messages").select("id").eq("workspace_id", workspaceId).limit(1);
  const today = todayISO();
  const projectById = new Map(projects.map((p) => [p.id, p]));
  const liveProjects = projects.filter((p) => p.status !== "archived" && p.status !== "completed");
  const activeProjects = projects.filter((p) => ["planning", "active", "submitted"].includes(p.status));
  const liveTasks = tasks.filter((t) => projectById.get(t.project_id)?.status !== "archived");
  const all = computeProgress(liveTasks, today);
  const mine = liveTasks.filter((t) => t.assignee_id === profile.id);
  const myOpen = mine.filter((t) => t.status !== "done");
  const myStats = computeProgress(mine, today);
  const focus = sortTasks(myOpen, "deadline").slice(0, 6);
  const dueToday = myOpen.filter((t) => t.due_date === today).length;

  // Upcoming deadlines: competition deadlines + milestones, next 14 days.
  const deadlines: Deadline[] = [];
  for (const p of liveProjects) {
    for (const [label, iso] of [["Pendaftaran", p.registration_deadline], ["Pengumpulan", p.submission_deadline]] as const) {
      if (!iso) continue;
      const d = daysUntilTimestamp(iso);
      if (d < 0 || d > 14) continue;
      deadlines.push({
        key: `${p.id}-${label}`, when: new Date(iso).getTime(), label: d === 0 ? "Hari ini" : `${d} hari`, title: `${label} ditutup`,
        sub: `${p.icon} ${p.name}`, href: `/w/${workspaceId}/projects/${p.id}`, icon: <CalendarClock className="size-4" />, tone: d <= 2 ? "bg-rose-100 text-rose-700" : "bg-primary-soft text-primary",
      });
    }
  }
  for (const m of (milestonesRes.data ?? []) as { id: string; title: string; due_date: string; project_id: string }[]) {
    const d = daysUntil(m.due_date, today);
    const p = projectById.get(m.project_id);
    if (!p || d > 14 || p.status === "archived") continue;
    deadlines.push({
      key: m.id, when: new Date(`${m.due_date}T23:59:00`).getTime(), label: d < 0 ? "Terlambat" : d === 0 ? "Hari ini" : `${d}d`, title: m.title,
      sub: `${p.icon} ${p.name} · ${formatDate(m.due_date, "d MMM")}`, href: `/w/${workspaceId}/projects/${p.id}/milestones`, icon: <Flag className="size-4" />,
      tone: d < 0 ? "bg-rose-100 text-rose-700" : d <= 2 ? "bg-amber-100 text-amber-800" : "bg-sky-100 text-sky-700",
    });
  }
  deadlines.sort((a, b) => a.when - b.when);

  const tasksByProject = new Map<string, typeof tasks>();
  tasks.forEach((t) => tasksByProject.set(t.project_id, [...(tasksByProject.get(t.project_id) ?? []), t]));
  const canCreate = canManageProjects(workspace.role);
  const openByMember = new Map<string, number>();
  liveTasks.filter((t) => t.assignee_id && t.status !== "done").forEach((t) => openByMember.set(t.assignee_id!, (openByMember.get(t.assignee_id!) ?? 0) + 1));

  const nudge =
    myStats.overdue > 0
      ? `Ada ${myStats.overdue} tugas kamu yang lewat tenggat — yuk, beresin dulu.`
      : dueToday > 0
        ? `${dueToday} tugas kamu jatuh tempo hari ini.`
        : mine.length > 0 && myOpen.length === 0
          ? "Keren! Semua tugas kamu sudah selesai. 🎉"
          : "Yuk, majukan kompetisimu hari ini.";

  const tz = process.env.NEXT_PUBLIC_APP_TIMEZONE || "Asia/Jakarta";
  const dateLabel = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: tz }).format(new Date());

  const pulse = [
    { label: "Proyek aktif", value: activeProjects.length, cls: "text-foreground" },
    { label: "Total tugas", value: all.total, cls: "text-foreground" },
    { label: "Selesai", value: all.done, cls: "text-emerald-600" },
    { label: "Dikerjakan", value: all.inProgress, cls: "text-primary" },
    { label: "Terlambat", value: all.overdue, cls: all.overdue ? "text-rose-600" : "text-muted-foreground" },
  ];

  return (
    <PageContainer>
      <OnboardingChecklist
        items={[
          { label: "Buat ruang kerja", done: true, href: `/w/${workspaceId}` },
          { label: "Undang teman", done: members.length > 1, href: `/w/${workspaceId}/members` },
          { label: "Buat proyek kompetisi", done: projects.length > 0, href: `/w/${workspaceId}/projects` },
          { label: "Tambahkan tugas pertama", done: tasks.length > 0, href: `/w/${workspaceId}/projects` },
          { label: "Mulai diskusi", done: Boolean(firstMessage.data?.length), href: `/w/${workspaceId}/chat` },
        ]}
      />
      {joined && <JoinedToast workspaceName={workspace.name} />}

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between animate-fade-up">
        <div>
          <p className="text-[13px] font-semibold capitalize text-muted-foreground">{dateLabel}</p>
          <h1 className="mt-1 text-[1.65rem] font-extrabold leading-tight tracking-tight">Halo, selamat datang kembali, {firstName(profile.full_name)}! 👋</h1>
          <p className="mt-1 text-[15px] text-muted-foreground">{nudge}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href={`/w/${workspaceId}/chat`}><MessagesSquare /> Obrolan tim</Link>
          </Button>
          {canCreate && (
            <Button asChild>
              <Link href={`/w/${workspaceId}/projects/baru`}><Plus /> Buat Project Kompetisi</Link>
            </Button>
          )}
        </div>
      </div>

      {/* Workspace pulse: one compact strip instead of many cards */}
      <section aria-label="Denyut ruang kerja" className="rounded-2xl border bg-card p-4 shadow-soft sm:p-5">
        <div className="grid grid-cols-3 gap-y-4 sm:grid-cols-5">
          {pulse.map((s, i) => (
            <div key={s.label} className={cn("px-1 sm:px-4", i > 0 && "sm:border-l")}>
              <p className={cn("text-2xl font-extrabold tabular-nums", s.cls)}>{s.value}</p>
              <p className="text-xs font-semibold text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center gap-3">
          <Progress value={all.percent} label="Penyelesaian tugas ruang kerja" className="flex-1" />
          <span className="text-xs font-bold tabular-nums">{all.percent}% selesai</span>
        </div>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel
            title="Fokusmu"
            action={<Link href={`/w/${workspaceId}/my-tasks`} className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">Tugas saya <ArrowRight className="size-3.5" /></Link>}
          >
            {focus.length === 0 ? (
              <EmptyState
                compact
                emoji={mine.length ? "🎉" : "🧘"}
                title={mine.length ? "Keren! Semua tugas sudah selesai." : "Belum ada tugas untukmu"}
                description={mine.length ? "Istirahat dulu, atau ambil tugas dari papan proyek." : "Buka papan proyek dan ambil satu tugas."}
                className="border-none bg-transparent"
              />
            ) : (
              <ul className="flex flex-col">
                {focus.map((t) => {
                  const p = projectById.get(t.project_id);
                  return (
                    <li key={t.id}>
                      <Link href={`/w/${workspaceId}/my-tasks?task=${t.id}`} className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-muted/60">
                        {p && <IconTile icon={p.icon} color={p.color} size="sm" />}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{t.title}</span>
                          <span className="block truncate text-xs text-muted-foreground">{p?.name}</span>
                        </span>
                        <span className="hidden sm:block"><PriorityBadge priority={t.priority} /></span>
                        <DueChip date={t.due_date} status={t.status} today={today} />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[15px] font-bold tracking-tight">Kompetisi aktif</h2>
              <Link href={`/w/${workspaceId}/projects`} className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">
                Semua proyek <ArrowRight className="size-3.5" />
              </Link>
            </div>
            {activeProjects.length === 0 ? (
              <EmptyState
                emoji="🏁"
                title="Belum ada proyek? Yuk, buat yang pertama."
                description={canCreate ? "Buat proyek untuk kompetisi yang kamu ikuti dan mulai bagi tugas." : "Minta admin membuat proyek kompetisi."}
                action={canCreate && <Button asChild><Link href={`/w/${workspaceId}/projects/baru`}><Plus /> Buat Project Kompetisi</Link></Button>}
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {activeProjects.slice(0, 4).map((p) => (
                  <ProjectCard key={p.id} project={p} stats={computeProgress(tasksByProject.get(p.id) ?? [], today)} href={`/w/${workspaceId}/projects/${p.id}`} />
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <Panel
            title="Tenggat Mendatang"
            action={<Link href={`/w/${workspaceId}/calendar`} className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">Calendar <ArrowRight className="size-3.5" /></Link>}
          >
            {deadlines.length === 0 ? (
              <EmptyState compact emoji="📅" title="Tidak ada tenggat dalam 2 minggu ke depan" description="Tenggat kompetisi dan milestone tampil di sini." className="border-none bg-transparent" />
            ) : (
              <ul className="flex flex-col">
                {deadlines.slice(0, 6).map((d) => (
                  <li key={d.key}>
                    <Link href={d.href} className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-muted/60">
                      <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", d.tone)}>{d.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{d.title}</span>
                        <span className="block truncate text-xs text-muted-foreground">{d.sub}</span>
                      </span>
                      <span className={cn("shrink-0 rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums", d.tone)}>{d.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel
            title="Aktivitas terbaru"
            action={<Link href={`/w/${workspaceId}/activity`} className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">Lihat semua <ArrowRight className="size-3.5" /></Link>}
          >
            <ActivityFeed items={activity} members={members} />
          </Panel>

          <Panel
            title={`Tim · ${members.length}`}
            action={<Link href={`/w/${workspaceId}/members`} className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">Anggota <ArrowRight className="size-3.5" /></Link>}
          >
            <ul className="flex flex-col">
              {members.slice(0, 8).map((m) => (
                <li key={m.user_id} className="flex items-center gap-3 rounded-xl px-2 py-2">
                  <UserAvatar name={m.profile.full_name} src={m.profile.avatar_url} seed={m.user_id} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{m.profile.full_name}{m.user_id === profile.id && " (kamu)"}</span>
                    <span className="text-xs text-muted-foreground">{ROLE_LABEL[m.role]}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground">
                    <ListTodo className="size-3.5" /> {openByMember.get(m.user_id) ?? 0} terbuka
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </PageContainer>
  );
}
