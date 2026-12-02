import Link from "next/link";
import { CalendarClock, CheckCircle2 } from "lucide-react";
import { IconTile } from "@/components/ui/icon-picker";
import { Progress } from "@/components/ui/progress";
import { daysUntilTimestamp, formatDate } from "@/lib/dates";
import type { ProgressStats } from "@/lib/progress";
import type { Project } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ProjectStatusBadge } from "./project-status-badge";

export function DeadlineChip({ iso, label = "Pengumpulan" }: { iso: string | null; label?: string }) {
  if (!iso) return <span className="text-xs text-muted-foreground">Tenggat {label.toLowerCase()} belum diisi</span>;
  const d = daysUntilTimestamp(iso);
  const tone = d < 0 ? "text-muted-foreground" : d <= 3 ? "text-rose-600" : d <= 10 ? "text-amber-700" : "text-foreground/70";
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-semibold", tone)}>
      <CalendarClock className="size-3.5" />
      {d < 0 ? `${label} sudah ditutup` : d === 0 ? `${label} hari ini` : `${d} hari menuju ${label.toLowerCase()}`}
      <span className="font-medium text-muted-foreground">· {formatDate(iso, "d MMM")}</span>
    </span>
  );
}

export function ProjectCard({ project, stats, href }: { project: Project; stats: ProgressStats; href: string }) {
  return (
    <Link
      href={href}
      className="group flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-[#dcd6f5] hover:shadow-lift"
    >
      <div className="flex items-start gap-3">
        <IconTile icon={project.icon} color={project.color} size="lg" />
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 font-bold leading-snug tracking-tight group-hover:text-primary">{project.name}</h3>
          <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
            {[project.competition_name, project.category].filter(Boolean).join(" · ") || "Proyek kompetisi"}
          </p>
        </div>
      </div>
      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <CheckCircle2 className="size-3.5" /> {stats.done}/{stats.total} tugas
          </span>
          <span className="tabular-nums text-foreground">{stats.percent}%</span>
        </div>
        <Progress value={stats.percent} label={`Progres ${project.name}`} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ProjectStatusBadge status={project.status} />
        <DeadlineChip iso={project.submission_deadline} />
      </div>
    </Link>
  );
}
