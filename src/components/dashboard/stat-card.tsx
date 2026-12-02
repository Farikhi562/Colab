import { cn } from "@/lib/utils";

export function StatCard({
  label, value, icon, hint, tone = "violet", className,
}: {
  label: string;
  value: React.ReactNode;
  icon: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "violet" | "blue" | "mint" | "rose" | "amber";
  className?: string;
}) {
  const tones = {
    violet: "bg-violet-100 text-violet-600",
    blue: "bg-sky-100 text-sky-600",
    mint: "bg-emerald-100 text-emerald-600",
    rose: "bg-rose-100 text-rose-600",
    amber: "bg-amber-100 text-amber-700",
  };
  return (
    <div className={cn("flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-soft sm:p-5", className)}>
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-semibold text-muted-foreground">{label}</span>
        <span className={cn("grid size-8 place-items-center rounded-lg [&_svg]:size-4", tones[tone])}>{icon}</span>
      </div>
      <div>
        <div className="text-[1.75rem] font-extrabold leading-none tracking-tight tabular-nums">{value}</div>
        {hint && <div className="mt-1.5 text-xs font-medium text-muted-foreground">{hint}</div>}
      </div>
    </div>
  );
}

export function Panel({
  title, action, children, className, bodyClassName,
}: { title: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={cn("rounded-2xl border bg-card shadow-soft", className)}>
      <header className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
        <h2 className="text-[15px] font-bold tracking-tight">{title}</h2>
        {action}
      </header>
      <div className={cn("px-3 pb-3", bodyClassName)}>{children}</div>
    </section>
  );
}
