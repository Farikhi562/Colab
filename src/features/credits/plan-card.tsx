import Link from "next/link";
import { planOf } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { getAiUsage, getWorkspacePlan } from "./credits";
import { CreditMeter } from "./credit-meter";

/** Plan and usage on the settings page. Limits are enforced by the database. */
export async function PlanCard({ workspaceId, members, activeProjects }: { workspaceId: string; members: number; activeProjects: number }) {
  const supabase = await createClient();
  const [current, usage] = await Promise.all([getWorkspacePlan(supabase, workspaceId), getAiUsage(supabase, workspaceId)]);
  const plan = planOf(current.plan);
  const rows = [
    { label: "Anggota", used: members, limit: plan.limits.members, unit: "" },
    { label: "Proyek aktif", used: activeProjects, limit: plan.limits.activeProjects, unit: "" },
    { label: "Penyimpanan", used: Math.round(current.storageBytes / 1024 / 1024), limit: plan.limits.storageMb, unit: " MB" },
  ];
  const over = rows.some((r) => r.limit !== null && r.used > r.limit);

  return (
    <section className="rounded-2xl border bg-card p-5 shadow-soft sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-bold">Paket: {plan.name}</h2>
        {current.lifetime && <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-bold text-primary">Premium seumur hidup</span>}
      </div>
      <p className="mb-4 text-[13px] text-muted-foreground">
        {current.lifetime ? (
          "Aktif selamanya tanpa pembayaran."
        ) : (
          <>
            Paket berbayar segera hadir. <Link href="/#pricing" className="font-semibold text-primary">Lihat paket</Link>
          </>
        )}
      </p>
      <div className="mb-4 grid gap-3 text-sm sm:grid-cols-3">
        {rows.map((r) => (
          <div key={r.label}>
            <p className="text-xs font-semibold text-muted-foreground">{r.label}</p>
            <p className={cn("mt-0.5 font-bold", r.limit !== null && r.used > r.limit && "text-amber-600")}>
              {r.used}{r.unit} / {r.limit === null ? "tanpa batas" : `${r.limit}${r.unit}`}
            </p>
          </div>
        ))}
      </div>
      {over && (
        <p className="mb-4 rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
          Ruang kerja ini melewati batas paket {plan.name}. Semua data tetap aman, tapi belum bisa menambah sampai kembali di bawah batas.
          Paket berbayar segera hadir.
        </p>
      )}
      <CreditMeter usage={usage} />
    </section>
  );
}
