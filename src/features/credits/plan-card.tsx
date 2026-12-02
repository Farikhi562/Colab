import { planOf } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { getAiUsage } from "./credits";
import { CreditMeter } from "./credit-meter";

/** Plan and usage on the settings page. Informational: nothing is blocked or deleted here. */
export async function PlanCard({ workspaceId, members, activeProjects }: { workspaceId: string; members: number; activeProjects: number }) {
  const supabase = await createClient();
  const [usage, files] = await Promise.all([
    getAiUsage(supabase, workspaceId),
    supabase.from("project_resources").select("size_bytes").eq("workspace_id", workspaceId).not("size_bytes", "is", null),
  ]);
  const plan = planOf(usage?.plan);
  const storageMb = Math.round((files.data ?? []).reduce((sum, r) => sum + Number(r.size_bytes ?? 0), 0) / 1024 / 1024);
  const rows = [
    { label: "Anggota", used: members, limit: plan.limits.members, unit: "" },
    { label: "Project aktif", used: activeProjects, limit: plan.limits.activeProjects, unit: "" },
    { label: "Storage file project", used: storageMb, limit: plan.limits.storageMb, unit: " MB" },
  ];
  const over = rows.some((r) => r.limit !== null && r.used > r.limit);

  return (
    <section className="rounded-2xl border bg-card p-5 shadow-soft sm:p-6">
      <h2 className="font-bold">Paket: {plan.name}</h2>
      <p className="mb-4 text-[13px] text-muted-foreground">{plan.tagline} Pembayaran belum tersedia.</p>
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
          Workspace ini melewati batas paket {plan.name}. Semua data tetap aman dan tidak ada yang dihapus atau diblokir saat ini.
        </p>
      )}
      <CreditMeter usage={usage} />
    </section>
  );
}
