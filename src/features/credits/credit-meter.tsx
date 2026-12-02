import { formatDate } from "@/lib/dates";
import { planOf } from "@/lib/plans";
import { cn } from "@/lib/utils";
import type { AiUsage } from "./credits";

export function CreditMeter({ usage }: { usage: AiUsage | null }) {
  if (!usage) {
    return (
      <p className="rounded-2xl border border-dashed p-3 text-xs text-muted-foreground">
        Pelacakan kredit AI belum aktif untuk ruang kerja ini.
      </p>
    );
  }
  const percent = usage.limit ? Math.min(100, Math.round((usage.used / usage.limit) * 100)) : 100;
  const empty = usage.remaining === 0;
  const low = !empty && usage.remaining <= Math.ceil(usage.limit * 0.2);
  return (
    <section aria-label="Kredit AI" className="rounded-2xl border bg-card p-4 shadow-soft">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-sm font-bold">
          Kredit AI · <span className="text-primary">{planOf(usage.plan).name}</span>
        </p>
        <p className="text-xs text-muted-foreground">
          {usage.used} dari {usage.limit} terpakai · sisa <b className="text-foreground">{usage.remaining}</b> · reset {formatDate(usage.resetsOn, "d MMM yyyy")}
        </p>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={usage.limit} aria-valuenow={usage.used}>
        <div className={cn("h-full rounded-full", empty ? "bg-rose-500" : low ? "bg-amber-500" : "bg-primary")} style={{ width: `${percent}%` }} />
      </div>
      {empty ? (
        <p role="alert" className="mt-2 text-xs font-semibold text-destructive">Kredit bulan ini habis. Fitur lain tetap jalan; AI aktif lagi saat reset. Paket berbayar segera hadir.</p>
      ) : low ? (
        <p className="mt-2 text-xs font-semibold text-amber-600">Kredit tinggal sedikit. Pakai untuk pertanyaan yang paling penting ya.</p>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">1 permintaan AI yang berhasil = 1 kredit, dipakai bersama satu ruang kerja.</p>
      )}
    </section>
  );
}
