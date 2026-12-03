"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarClock, Check, Sparkles, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { TASK_PRIORITY, TASK_PRIORITY_KEYS } from "@/lib/constants";
import { formatDate } from "@/lib/dates";
import type { TaskPriority } from "@/lib/types";
import { cn } from "@/lib/utils";
import { analyzeProjectAction, createApprovedTasksAction } from "./actions";
import type { EvidenceRef, Facts, TeamMember } from "./facts";
import { MAX_QUESTION, type Analysis, type Proposal } from "./schema";

const SUGGESTIONS = [
  { label: "Analisis proyekku", question: "Analisis kondisi proyek ini dan apa yang harus diprioritaskan hari ini." },
  { label: "Apa hambatan terbesar kita?", question: "Apa hambatan terbesar kita sekarang?" },
  { label: "Rencanakan 7 hari", question: "Susun rencana eksekusi 7 hari ke depan." },
  { label: "Cek kesiapan pengumpulan", question: "Cek kesiapan pengumpulan: apa yang belum siap dan apa risikonya?" },
  { label: "Analisis beban tim", question: "Analisis pembagian kerja tim. Ada yang kelihatannya kebanyakan?" },
  { label: "Keputusan yang belum jadi tugas", question: "Ringkas diskusi terakhir dan temukan keputusan yang belum dibuatkan tugas." },
];

const CONDITION = {
  on_track: { label: "Sesuai jalur", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  at_risk: { label: "Perlu perhatian", className: "bg-amber-50 text-amber-700 ring-amber-200" },
  critical: { label: "Kritis", className: "bg-rose-50 text-rose-700 ring-rose-200" },
  unknown: { label: "Data belum cukup", className: "bg-slate-100 text-slate-600 ring-slate-200" },
} as const;

type Draft = Proposal & { key: string; selected: boolean };

function Panel({ title, icon, hint, children, className }: { title: string; icon?: React.ReactNode; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 rounded-2xl border bg-card p-5 shadow-soft", className)}>
      <h2 className="flex items-center gap-2 text-sm font-bold [&_svg]:size-4 [&_svg]:text-primary">
        {icon}
        {title}
      </h2>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Evidence({ items }: { items: EvidenceRef[] }) {
  if (!items.length) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {items.map((item) => (
        <Link
          key={item.ref}
          href={item.href ?? "#"}
          target="_blank"
          className="max-w-full truncate rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary hover:underline"
        >
          {item.kind === "message" ? "💬 " : ""}
          {item.label}
        </Link>
      ))}
    </div>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-[13px] text-muted-foreground">{children}</p>;

export function MissionControl({
  workspaceId, projectId, facts, members, aiReady,
}: { workspaceId: string; projectId: string; facts: Facts; members: TeamMember[]; aiReady: boolean }) {
  const router = useRouter();
  const [question, setQuestion] = React.useState("");
  const [analysis, setAnalysis] = React.useState<Analysis | null>(null);
  const [asked, setAsked] = React.useState("");
  const [cached, setCached] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [drafts, setDrafts] = React.useState<Draft[]>([]);
  const [history, setHistory] = React.useState<{ question: string; answer: string }[]>([]);
  const [asking, startAsking] = React.useTransition();
  const [saving, startSaving] = React.useTransition();

  const ask = (text: string) => {
    const value = text.trim();
    if (value.length < 3 || asking || saving) return;
    setError(null);
    startAsking(async () => {
      try {
        const res = await analyzeProjectAction(workspaceId, projectId, { requestId: crypto.randomUUID?.(), question: value, history: history.filter((h) => h.question !== value) });
        if (!res.ok) return void setError(res.error);
        const next = res.data.analysis;
        setAnalysis(next);
        setAsked(value);
        setCached(res.data.cached);
        setQuestion("");
        router.refresh(); // updates the credit meter
        setDrafts(next.proposals.map((p, i) => ({ ...p, key: `${Date.now()}-${i}`, selected: true })));
        setHistory((h) => [...h, { question: value, answer: next.answer.slice(0, 400) }].slice(-2));
      } catch {
        setError("Koneksi bermasalah. Coba lagi ya.");
      }
    });
  };

  const update = (key: string, patch: Partial<Draft>) => setDrafts((list) => list.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  const selected = drafts.filter((d) => d.selected);

  const approve = () => {
    startSaving(async () => {
      try {
        const res = await createApprovedTasksAction(
          workspaceId,
          projectId,
          selected.map(({ key, title, description, priority, assigneeId, dueDate }) => ({ key, title, description, priority, assigneeId, dueDate })),
        );
        if (!res.ok) return void toast.error(res.error);
        const { created, failed } = res.data;
        setDrafts((list) => list.filter((d) => !created.includes(d.key)));
        if (created.length) toast.success(`${created.length} tugas masuk ke Kanban 🎉`);
        if (failed) toast.error(failed);
        router.refresh();
      } catch {
        toast.error("Koneksi bermasalah. Cek Papan Tugas dulu sebelum coba lagi.");
      }
    });
  };

  const stats = [
    { label: "Progres tugas", value: `${facts.completion}%`, sub: `${facts.doneTasks}/${facts.totalTasks} selesai` },
    { label: "Terlambat", value: String(facts.overdueTasks), sub: `${facts.openTasks} tugas masih jalan` },
    { label: "Deliverable siap", value: facts.readiness.total ? `${facts.readiness.percent}%` : "—", sub: `${facts.readiness.ready}/${facts.readiness.total} disetujui/terkumpul` },
    {
      label: "Menuju pengumpulan",
      value: facts.daysToSubmission === null ? "—" : facts.daysToSubmission < 0 ? "Lewat" : `${facts.daysToSubmission} hari`,
      sub: facts.daysToSubmission === null ? "Tenggat belum diisi" : "dari hari ini",
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-3xl border bg-gradient-to-br from-primary-soft to-card p-5 shadow-soft sm:p-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(question);
          }}
          className="flex flex-col gap-3 sm:flex-row"
        >
          <Input
            aria-label="Tanya Mission Control"
            placeholder="Mau tahu apa soal proyek ini?"
            value={question}
            maxLength={MAX_QUESTION}
            onChange={(e) => setQuestion(e.target.value)}
            className="h-11 flex-1"
          />
          <Button type="submit" size="lg" loading={asking} disabled={saving || question.trim().length < 3}>
            {!asking && <Sparkles />} Tanya AI
          </Button>
        </form>
        <div className="mt-3 flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s.label}
              type="button"
              disabled={asking || saving}
              onClick={() => ask(s.question)}
              className="rounded-full border bg-card px-3 py-1.5 text-xs font-semibold text-foreground/80 transition hover:border-primary hover:text-primary disabled:opacity-50"
            >
              {s.label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          {aiReady
            ? "Saat kamu bertanya, ringkasan data proyek ini (judul tugas, nama anggota, chat proyek terbaru) dikirim ke penyedia AI (Groq atau Google Gemini; cadangan: OpenRouter bila diaktifkan). AI tidak mengubah data tanpa persetujuanmu."
            : "AI belum diaktifkan di server. Ringkasan di bawah tetap jalan karena dihitung langsung dari data."}
        </p>
      </section>

      {asking && (
        <div role="status" className="animate-pulse rounded-2xl border bg-card p-5 text-sm font-semibold text-muted-foreground">
          Lagi baca data proyek… sebentar ya ✨
        </div>
      )}
      {error && !asking && (
        <div role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/5 p-4 text-sm font-semibold text-destructive">
          {error}
        </div>
      )}

      {analysis && !asking && (
        <div className="flex flex-col gap-4 animate-fade-up">
          <Panel title="Jawaban AI" icon={<Sparkles />} hint={`“${asked}”${cached ? " · dari cache 5 menit" : ""} · analisis & saran AI, cek bukti sebelum memutuskan`}>
            <Badge className={cn("mb-2", CONDITION[analysis.condition].className)}>{CONDITION[analysis.condition].label}</Badge>
            <p className="whitespace-pre-line text-sm leading-relaxed">{analysis.answer}</p>
            {analysis.risks.length > 0 && (
              <ul className="mt-4 flex flex-col gap-3">
                {analysis.risks.map((r, i) => (
                  <li key={i} className="text-sm">
                    <span aria-hidden>⚠️ </span>
                    {r.text}
                    <Evidence items={r.evidence} />
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {analysis.priorities.length > 0 && (
            <Panel title="Prioritas Cerdas" hint="Saran urutan kerja dari AI">
              <ol className="grid gap-3 md:grid-cols-3">
                {analysis.priorities.map((p, i) => (
                  <li key={i} className="rounded-xl bg-muted/60 p-3">
                    <span className="text-xs font-bold text-primary">#{i + 1}</span>
                    <p className="text-sm font-bold">{p.action}</p>
                    <p className="mt-1 text-[13px] text-muted-foreground">{p.why}</p>
                    <Evidence items={p.evidence} />
                  </li>
                ))}
              </ol>
            </Panel>
          )}

          {analysis.plan.length > 0 && (
            <Panel title="Rencana 7 Hari" icon={<CalendarClock />} hint="Draf dari AI, belum disimpan ke kalender">
              <ol className="flex flex-col divide-y">
                {analysis.plan.map((d) => (
                  <li key={d.date} className="flex flex-col gap-1 py-2 sm:flex-row sm:gap-4">
                    <span className="w-28 shrink-0 text-[13px] font-bold">{formatDate(d.date, "EEE, d MMM")}</span>
                    <div className="min-w-0 text-sm">
                      {d.focus}
                      <Evidence items={d.evidence} />
                    </div>
                  </li>
                ))}
              </ol>
            </Panel>
          )}

          {drafts.length > 0 && (
            <Panel title="Usulan Tugas" icon={<Check />} hint="Ubah dulu kalau perlu. Hanya yang kamu centang dan setujui yang dibuat.">
              <ul className="flex flex-col gap-3">
                {drafts.map((d) => (
                  <li key={d.key} className={cn("rounded-xl border p-3", !d.selected && "opacity-60")}>
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="size-4 shrink-0 accent-[var(--color-primary)]"
                        checked={d.selected}
                        disabled={saving}
                        onChange={(e) => update(d.key, { selected: e.target.checked })}
                        aria-label={`Pilih ${d.title}`}
                      />
                      <Input aria-label="Judul tugas" value={d.title} maxLength={200} disabled={saving} onChange={(e) => update(d.key, { title: e.target.value })} />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={saving}
                        aria-label="Tolak usulan"
                        onClick={() => setDrafts((list) => list.filter((x) => x.key !== d.key))}
                      >
                        <X />
                      </Button>
                    </div>
                    <Textarea
                      aria-label="Deskripsi tugas"
                      className="mt-2 min-h-[56px]"
                      value={d.description}
                      maxLength={1000}
                      disabled={saving}
                      onChange={(e) => update(d.key, { description: e.target.value })}
                    />
                    <div className="mt-2 grid gap-2 sm:grid-cols-3">
                      <NativeSelect aria-label="PIC" value={d.assigneeId ?? ""} disabled={saving} onChange={(e) => update(d.key, { assigneeId: e.target.value || null })}>
                        <option value="">Belum ada PIC</option>
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                      </NativeSelect>
                      <Input aria-label="Tenggat" type="date" value={d.dueDate ?? ""} disabled={saving} onChange={(e) => update(d.key, { dueDate: e.target.value || null })} />
                      <NativeSelect aria-label="Prioritas" value={d.priority} disabled={saving} onChange={(e) => update(d.key, { priority: e.target.value as TaskPriority })}>
                        {TASK_PRIORITY_KEYS.map((k) => (
                          <option key={k} value={k}>Prioritas {TASK_PRIORITY[k].label}</option>
                        ))}
                      </NativeSelect>
                    </div>
                    {d.why && <p className="mt-2 text-[13px] text-muted-foreground">Kenapa: {d.why}</p>}
                    <Evidence items={d.evidence} />
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <Button type="button" variant="ghost" disabled={saving} onClick={() => setDrafts([])}>Tolak semua</Button>
                <Button type="button" loading={saving} disabled={!selected.length || selected.some((d) => !d.title.trim())} onClick={approve}>
                  Setujui & buat {selected.length} tugas
                </Button>
              </div>
            </Panel>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border bg-card p-4 shadow-soft">
            <p className="text-xs font-semibold text-muted-foreground">{s.label}</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">{s.value}</p>
            <p className="text-xs text-muted-foreground">{s.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Hambatan Kritis" icon={<AlertTriangle />} hint="Fakta dari data proyek">
          {facts.blockers.length === 0 ? (
            <Empty>Tidak ada hambatan yang terdeteksi 🎉</Empty>
          ) : (
            <ul className="flex flex-col gap-2">
              {facts.blockers.map((b, i) => (
                <li key={i}>
                  <Link href={b.href} className="flex items-start gap-2 rounded-lg p-1.5 hover:bg-muted">
                    <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", b.severity === "high" ? "bg-rose-500" : "bg-amber-500")} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{b.label}</span>
                      <span className="text-xs text-muted-foreground">{b.detail}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Beban Kerja Tim" icon={<Users />} hint={`Perkiraan dari jumlah tugas, bukan ukuran kinerja · ${facts.unassignedOpen} tugas belum ada PIC`}>
          <ul className="flex flex-col gap-2">
            {facts.workload.map((w) => (
              <li key={w.memberId} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                <span className="min-w-0 truncate font-semibold">{w.name}</span>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  {w.open} jalan · {w.overdue} telat · {w.upcoming} minggu ini
                  {w.maybeOverloaded && <Badge className="bg-amber-50 text-amber-700 ring-amber-200">mungkin kebanyakan</Badge>}
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Tenggat 14 Hari" icon={<CalendarClock />}>
          {facts.upcoming.length === 0 ? (
            <Empty>Tidak ada tenggat dekat.</Empty>
          ) : (
            <ul className="flex flex-col gap-2">
              {facts.upcoming.map((d, i) => (
                <li key={i}>
                  <Link href={d.href} className="flex justify-between gap-3 rounded-lg p-1.5 text-sm hover:bg-muted">
                    <span className="min-w-0 truncate font-semibold">{d.label}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{formatDate(d.date, "d MMM")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Perubahan Terbaru">
          {facts.changes.length === 0 ? (
            <Empty>Belum ada aktivitas.</Empty>
          ) : (
            <ul className="flex flex-col gap-2">
              {facts.changes.map((c, i) => (
                <li key={i} className="flex justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate">{c.text}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatDate(c.at, "d MMM")}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
