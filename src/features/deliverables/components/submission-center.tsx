"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarCheck2, Check, CheckCheck, Circle, Eye, Send, Timer } from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressRing } from "@/components/ui/progress";
import { DELIVERABLE_STATUS, DELIVERABLE_STATUS_KEYS } from "@/lib/constants";
import { daysUntilTimestamp, formatDateTime } from "@/lib/dates";
import { computeReadiness, isDeliverableOverdue, isReady } from "@/lib/deliverables";
import type { Deliverable, Member, WorkspaceRole } from "@/lib/types";
import { cn } from "@/lib/utils";
import { confirmSubmissionAction } from "../actions";
import { DueLabel } from "./deliverables-view";

interface Props {
  base: string;
  deliverables: Deliverable[];
  members: Member[];
  role: WorkspaceRole;
  submissionDeadline: string | null;
}

function Panel({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border bg-card shadow-soft">
      <h2 className="flex items-center gap-2 px-5 pt-4 pb-2 text-[15px] font-bold [&_svg]:size-4 [&_svg]:text-muted-foreground">{icon}{title}</h2>
      <div className="px-3 pb-3">{children}</div>
    </section>
  );
}

export function SubmissionCenter({ base, deliverables, members, role, submissionDeadline }: Props) {
  const router = useRouter();
  const [confirming, setConfirming] = React.useState<Deliverable | null>(null);
  const isAdmin = role === "owner" || role === "admin";
  const byId = React.useMemo(() => new Map(members.map((m) => [m.user_id, m])), [members]);
  const r = computeReadiness(deliverables);
  const daysLeft = submissionDeadline ? daysUntilTimestamp(submissionDeadline) : null;
  const href = (d: Deliverable) => `${base}/deliverables?d=${d.id}`;

  const needsReview = deliverables.filter((d) => d.status === "in_review");
  const upcoming = deliverables
    .filter((d) => d.due_at && !isReady(d))
    .sort((a, b) => a.due_at!.localeCompare(b.due_at!))
    .slice(0, 6);
  const owners = members
    .map((m) => {
      const mine = deliverables.filter((d) => d.assignee_id === m.user_id);
      return { m, total: mine.length, ready: mine.filter(isReady).length, overdue: mine.filter((d) => isDeliverableOverdue(d)).length };
    })
    .filter((x) => x.total > 0)
    .sort((a, b) => b.total - b.ready - (a.total - a.ready));
  const unassigned = deliverables.filter((d) => !d.assignee_id && !isReady(d)).length;
  const order = (d: Deliverable) => ["submitted", "approved", "in_review", "in_progress", "not_started"].indexOf(d.status);

  if (deliverables.length === 0) {
    return (
      <EmptyState
        emoji="📦"
        title="Belum ada deliverable untuk dipantau"
        description="Kesiapan dihitung dari deliverable. Tambahkan yang diminta penyelenggara (proposal, pitch deck, prototipe…) untuk melihat mana yang siap."
        action={<Button asChild><Link href={`${base}/deliverables`}>Ke deliverable</Link></Button>}
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Readiness */}
      <section className="flex flex-col gap-5 rounded-2xl border bg-card p-5 shadow-soft md:flex-row md:items-center" aria-label="Kesiapan pengumpulan">
        <div className="flex items-center gap-4">
          <ProgressRing value={r.percent} size={104} stroke={10} />
          <div>
            <p className="text-lg font-extrabold leading-tight">
              {r.percent === 100 ? "Siap meluncur! 🚀" : r.percent >= 60 ? "Sedikit lagi 💪" : "Terus gas ✨"}
            </p>
            <p className="text-sm text-muted-foreground">{r.ready} dari {r.total} deliverable disetujui atau terkumpul</p>
            {submissionDeadline && (
              <p className={cn("mt-1 inline-flex items-center gap-1 text-xs font-bold", daysLeft !== null && daysLeft <= 3 ? "text-rose-600" : "text-primary")}>
                <CalendarCheck2 className="size-3.5" />
                {daysLeft !== null && daysLeft < 0 ? "Pengumpulan ditutup" : daysLeft === 0 ? "Pengumpulan ditutup hari ini" : `${daysLeft} hari menuju pengumpulan`} · {formatDateTime(submissionDeadline)}
              </p>
            )}
          </div>
        </div>
        <div className="grid flex-1 grid-cols-3 gap-y-3 sm:grid-cols-7 md:border-l md:pl-5">
          {[
            { label: "Total", v: r.total, cls: "text-foreground" },
            ...DELIVERABLE_STATUS_KEYS.map((s) => ({ label: DELIVERABLE_STATUS[s].label, v: r.byStatus[s], cls: s === "submitted" ? "text-emerald-600" : s === "approved" ? "text-sky-600" : s === "in_review" ? "text-amber-700" : "text-foreground" })),
            { label: "Terlambat", v: r.overdue, cls: r.overdue ? "text-rose-600" : "text-muted-foreground" },
          ].map((s) => (
            <div key={s.label} className="px-1">
              <p className={cn("text-xl font-extrabold tabular-nums", s.cls)}>{s.v}</p>
              <p className="text-[11px] font-semibold leading-tight text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>
      </section>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label="Deliverable per status">
        {DELIVERABLE_STATUS_KEYS.map((s) => (r.byStatus[s] ? <span key={s} className={cn("h-full", DELIVERABLE_STATUS[s].bar)} style={{ width: `${(r.byStatus[s] / r.total) * 100}%` }} title={`${DELIVERABLE_STATUS[s].label}: ${r.byStatus[s]}`} /> : null))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Panel title="Daftar periksa pengumpulan" icon={<CheckCheck />}>
          <ul className="flex flex-col" aria-label="Daftar periksa pengumpulan">
            {[...deliverables].sort((a, b) => order(a) - order(b)).map((d) => {
              const a = d.assignee_id ? byId.get(d.assignee_id) : undefined;
              const state = d.status === "submitted" ? "submitted" : d.status === "approved" ? "ready" : d.status === "in_review" ? "review" : "todo";
              return (
                <li key={d.id} className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-muted/60">
                  <span
                    className={cn(
                      "grid size-7 shrink-0 place-items-center rounded-full",
                      state === "submitted" ? "bg-emerald-500 text-white" : state === "ready" ? "bg-sky-500 text-white" : state === "review" ? "bg-amber-100 text-amber-700" : "border-2 border-[#d9d5e8] text-transparent",
                    )}
                    aria-label={state === "submitted" ? "Terkumpul" : state === "ready" ? "Disetujui, siap dikumpulkan" : state === "review" ? "Perlu ditinjau" : "Belum lengkap"}
                  >
                    {state === "submitted" ? <CheckCheck className="size-4" /> : state === "ready" ? <Check className="size-4" strokeWidth={3} /> : state === "review" ? <Eye className="size-3.5" /> : <Circle className="size-2" />}
                  </span>
                  <Link href={href(d)} className="min-w-0 flex-1">
                    <span className={cn("block truncate text-sm font-semibold", state === "submitted" && "text-muted-foreground line-through decoration-muted-foreground/40")}>{d.title}</span>
                    <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                      <span className="font-semibold">{DELIVERABLE_STATUS[d.status].label}</span>
                      <span>· {a ? a.profile.full_name : "Belum ada PIC"}</span>
                      {state !== "submitted" && <>· <DueLabel d={d} /></>}
                      {state === "submitted" && d.submitted_at && <span>· dikumpulkan {formatDateTime(d.submitted_at)}</span>}
                    </span>
                  </Link>
                  {isAdmin && state === "ready" && (
                    <Button size="sm" className="shrink-0 bg-emerald-600 hover:bg-emerald-700" onClick={() => setConfirming(d)}>
                      <Send /> <span className="hidden sm:inline">Konfirmasi pengumpulan</span><span className="sm:hidden">Kumpulkan</span>
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>

        <div className="flex min-w-0 flex-col gap-5">
          <Panel title={`Perlu ditinjau · ${needsReview.length}`} icon={<Eye />}>
            {needsReview.length === 0 ? (
              <p className="px-2 py-3 text-sm text-muted-foreground">Tidak ada yang menunggu tinjauan.</p>
            ) : (
              <ul>
                {needsReview.map((d) => (
                  <li key={d.id}>
                    <Link href={href(d)} className="flex items-center gap-2 rounded-xl px-2 py-2 text-sm font-semibold hover:bg-muted/60">
                      <span className="size-2 rounded-full bg-amber-500" /> <span className="truncate">{d.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Tenggat mendekat" icon={<Timer />}>
            {upcoming.length === 0 ? (
              <p className="px-2 py-3 text-sm text-muted-foreground">Tidak ada deliverable terbuka yang bertenggat.</p>
            ) : (
              <ul>
                {upcoming.map((d) => (
                  <li key={d.id}>
                    <Link href={href(d)} className="flex flex-col rounded-xl px-2 py-2 hover:bg-muted/60">
                      <span className="flex items-center gap-1.5 truncate text-sm font-semibold">
                        {isDeliverableOverdue(d) && <AlertTriangle className="size-3.5 shrink-0 text-rose-500" />}
                        {d.title}
                      </span>
                      <DueLabel d={d} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Siapa bertanggung jawab" icon={<CheckCheck />}>
            <ul>
              {owners.map(({ m, total, ready, overdue }) => (
                <li key={m.user_id} className="flex items-center gap-3 rounded-xl px-2 py-2">
                  <UserAvatar name={m.profile.full_name} src={m.profile.avatar_url} seed={m.user_id} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{m.profile.full_name}</span>
                  <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                    {ready}/{total} siap{overdue ? <span className="text-rose-600"> · {overdue} terlambat</span> : null}
                  </span>
                </li>
              ))}
              {unassigned > 0 && <li className="mx-2 mt-1 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">{unassigned} deliverable belum lengkap tanpa penanggung jawab</li>}
              {owners.length === 0 && unassigned === 0 && <li className="px-2 py-3 text-sm text-muted-foreground">Belum ada yang ditugaskan.</li>}
            </ul>
          </Panel>
        </div>
      </div>

      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(o) => !o && setConfirming(null)}
        title="Konfirmasi sudah dikumpulkan?"
        description={<>Konfirmasi hanya setelah tim <strong>benar-benar mengumpulkan “{confirming?.title}”</strong> ke penyelenggara. Disetujui saja belum berarti terkumpul.</>}
        confirmLabel="Ya, sudah dikumpulkan"
        onConfirm={async () => {
          if (!confirming) return;
          const res = await confirmSubmissionAction(confirming.id);
          if (!res.ok) return void toast.error(res.error);
          toast.success("Pengumpulan dikonfirmasi 🎉");
          setConfirming(null);
          router.refresh();
        }}
      />
    </div>
  );
}
