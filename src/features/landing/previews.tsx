// Static previews that mirror the real screens. Example content, not live data.
import { Bot, CheckCircle2, MessagesSquare, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

function Frame({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <figure className={cn("min-w-0 overflow-hidden rounded-2xl border bg-card shadow-lift", className)}>
      <div className="flex items-center gap-1.5 border-b bg-muted/60 px-3 py-2">
        <span className="size-2 rounded-full bg-rose-300" />
        <span className="size-2 rounded-full bg-amber-300" />
        <span className="size-2 rounded-full bg-emerald-300" />
        <figcaption className="ml-2 truncate text-[11px] font-semibold text-muted-foreground">{title}</figcaption>
      </div>
      <div className="p-3 sm:p-4">{children}</div>
    </figure>
  );
}

const COLUMNS = [
  { name: "Belum", dot: "bg-slate-400", cards: [["Riset pengguna", "Tinggi"], ["Susun anggaran", "Sedang"]] },
  { name: "Dikerjakan", dot: "bg-violet-500", cards: [["Bikin prototipe", "Tinggi"]] },
  { name: "Selesai", dot: "bg-emerald-500", cards: [["Daftar lomba", "Rendah"]] },
] as const;

export function BoardPreview({ className }: { className?: string }) {
  return (
    <Frame title="Papan Tugas · contoh tampilan" className={className}>
      <div className="grid grid-cols-3 gap-2">
        {COLUMNS.map((c) => (
          <div key={c.name} className="min-w-0 rounded-xl bg-muted/60 p-2">
            <p className="mb-2 flex items-center gap-1.5 truncate text-[11px] font-bold">
              <span className={cn("size-1.5 shrink-0 rounded-full", c.dot)} /> {c.name}
            </p>
            {c.cards.map(([title, priority]) => (
              <div key={title} className="mb-1.5 rounded-lg border bg-card p-2 shadow-soft transition-transform hover:-translate-y-0.5">
                <p className="text-[11px] font-semibold leading-snug">{title}</p>
                <p className="mt-1 text-[10px] font-bold text-primary">{priority}</p>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Frame>
  );
}

export function ChatPreview() {
  return (
    <Frame title="Obrolan Tim · contoh">
      <div className="flex flex-col gap-2 text-[13px]">
        <p className="self-start rounded-2xl bg-muted px-3 py-2">Fix ya, kita pakai ide yang nomor 2.</p>
        <p className="self-end rounded-2xl bg-primary px-3 py-2 text-primary-foreground">Sip. Aku jadiin tugas biar nggak tenggelam.</p>
        <p className="flex items-center gap-1.5 self-end text-[11px] font-semibold text-muted-foreground">
          <MessagesSquare className="size-3" /> Buat tugas dari pesan
        </p>
      </div>
    </Frame>
  );
}

export function SubmissionPreview() {
  const rows = [["Proposal", "Disetujui", "text-emerald-700 bg-emerald-50"], ["Pitch deck", "Ditinjau", "text-amber-700 bg-amber-50"], ["Video demo", "Belum mulai", "text-slate-600 bg-slate-100"]];
  return (
    <Frame title="Pusat Pengumpulan · contoh">
      <ul className="flex flex-col gap-2">
        {rows.map(([name, status, tone]) => (
          <li key={name} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[13px] font-semibold">
            <span className="flex items-center gap-2"><CheckCircle2 className="size-3.5 text-muted-foreground" />{name}</span>
            <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", tone)}>{status}</span>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

export function AiExample({ kind, ask, answer }: { kind: "companion" | "mission"; ask: string; answer: string[] }) {
  const Icon = kind === "companion" ? Bot : Sparkles;
  return (
    <div className="mt-4 flex flex-col gap-2 text-[13px]">
      <p className="self-end rounded-2xl bg-primary px-3 py-2 text-primary-foreground">{ask}</p>
      <div className="flex gap-2">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft text-primary"><Icon className="size-3.5" /></span>
        <ul className="min-w-0 rounded-2xl border bg-card px-3 py-2 leading-relaxed">
          {answer.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </div>
    </div>
  );
}
