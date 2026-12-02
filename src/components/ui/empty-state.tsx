import * as React from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon,
  emoji,
  title,
  description,
  action,
  className,
  compact,
}: {
  icon?: React.ReactNode;
  emoji?: string;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#dcd8ea] bg-card/60 text-center",
        compact ? "gap-2 px-4 py-8" : "gap-3 px-6 py-14",
        className,
      )}
    >
      <div
        className={cn(
          "relative grid place-items-center rounded-2xl bg-primary-soft text-primary",
          compact ? "size-11 text-xl" : "size-14 text-2xl",
        )}
      >
        <div className="bg-dots absolute -inset-3 -z-0 rounded-3xl opacity-70" aria-hidden />
        <span className="relative">{emoji ?? icon}</span>
      </div>
      <div className="max-w-sm">
        <h3 className={cn("font-bold tracking-tight", compact ? "text-sm" : "text-base")}>{title}</h3>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
