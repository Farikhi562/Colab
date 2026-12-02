import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatRupiah, PLAN_LIST } from "@/lib/plans";
import { cn } from "@/lib/utils";

export function PricingCards() {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-3">
      {PLAN_LIST.map((plan) => (
        <article key={plan.id} className={cn("flex h-full flex-col rounded-3xl border bg-card p-6 shadow-soft", plan.available && "border-primary shadow-lift")}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xl font-extrabold tracking-tight">{plan.name}</h3>
            <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold", plan.available ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground")}>
              {plan.available ? "FREE FOREVER" : "COMING SOON"}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{plan.tagline}</p>
          <p className="mt-5">
            <span className="text-4xl font-extrabold tracking-tight">{formatRupiah(plan.price)}</span>
            <span className="text-sm text-muted-foreground"> / workspace / month</span>
          </p>
          <p className="mt-1 text-xs font-semibold text-muted-foreground">{plan.available ? "Satu harga untuk seluruh tim" : "Rencana harga peluncuran, bisa berubah"}</p>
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
              <Link href="/register">Start for Free</Link>
            </Button>
          ) : (
            <Button size="lg" variant="outline" className="mt-6" disabled>
              Coming Soon
            </Button>
          )}
        </article>
      ))}
    </div>
  );
}
