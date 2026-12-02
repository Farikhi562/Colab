import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatRupiah, PLAN_LIST, type Plan } from "@/lib/plans";
import { cn } from "@/lib/utils";

const mb = (value: number) => (value >= 1024 ? `${value / 1024} GB` : `${value} MB`);
const COMPARISON: [string, (p: Plan) => string][] = [
  ["Harga per bulan", (p) => formatRupiah(p.price)],
  ["Anggota", (p) => String(p.limits.members)],
  ["Proyek aktif", (p) => (p.limits.activeProjects === null ? "Tanpa batas" : String(p.limits.activeProjects))],
  ["Penyimpanan", (p) => mb(p.limits.storageMb)],
  ["Kredit AI per bulan", (p) => p.limits.aiCredits.toLocaleString("id-ID")],
  ["Status", (p) => (p.available ? "Tersedia" : "Segera Hadir")],
];

export function PlanComparison() {
  return (
    <div className="mt-8 overflow-x-auto rounded-3xl border bg-card shadow-soft">
      <table className="w-full min-w-[420px] text-sm">
        <caption className="sr-only">Perbandingan paket per ruang kerja</caption>
        <thead>
          <tr className="border-b">
            <th scope="col" className="p-3 text-left">Perbandingan</th>
            {PLAN_LIST.map((p) => <th key={p.id} scope="col" className="p-3 text-center font-extrabold">{p.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {COMPARISON.map(([label, value]) => (
            <tr key={label} className="border-b last:border-0">
              <th scope="row" className="p-3 text-left font-semibold text-muted-foreground">{label}</th>
              {PLAN_LIST.map((p) => <td key={p.id} className="p-3 text-center font-semibold">{value(p)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PricingCards() {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-3">
      {PLAN_LIST.map((plan) => (
        <article key={plan.id} className={cn("flex h-full flex-col rounded-3xl border bg-card p-6 shadow-soft", plan.available && "border-primary shadow-lift")}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xl font-extrabold tracking-tight">{plan.name}</h3>
            <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold", plan.available ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground")}>
              {plan.available ? "Gratis Selamanya" : "Segera Hadir"}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{plan.tagline}</p>
          <p className="mt-5">
            <span className="text-4xl font-extrabold tracking-tight">{formatRupiah(plan.price)}</span>
            <span className="text-sm text-muted-foreground"> / ruang kerja / bulan</span>
          </p>
          <p className="mt-1 text-xs font-semibold text-muted-foreground">{plan.available ? "Gratis selamanya untuk seluruh tim" : "Segera Hadir · rencana harga peluncuran"}</p>
          <ul className="mt-5 flex flex-1 flex-col gap-2 text-sm">
            {plan.features.map((f) => (
              <li key={f} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                {f}
              </li>
            ))}
          </ul>
          {plan.available ? (
            <Button asChild size="lg" className="mt-6">
              <Link href="/register">Mulai Gratis</Link>
            </Button>
          ) : (
            <Button size="lg" variant="outline" className="mt-6" disabled>
              Segera Hadir
            </Button>
          )}
        </article>
      ))}
    </div>
  );
}
