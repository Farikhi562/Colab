import { cn } from "@/lib/utils";

interface ProgressProps {
  value: number;
  className?: string;
  barClassName?: string;
  label?: string;
}

export function Progress({ value, className, barClassName, label }: ProgressProps) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={v}
      aria-label={label ?? "Progress"}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-primary-soft", className)}
    >
      <div
        className={cn(
          "h-full rounded-full bg-gradient-to-r from-[#8b7cf0] to-primary transition-[width] duration-700 ease-out",
          v === 100 && "from-emerald-400 to-emerald-500",
          barClassName,
        )}
        style={{ width: `${v}%` }}
      />
    </div>
  );
}

/** Circular progress ring for overview cards. */
export function ProgressRing({ value, size = 64, stroke = 7, className }: { value: number; size?: number; stroke?: number; className?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className={cn("relative inline-grid place-items-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} className="fill-none stroke-primary-soft" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (v / 100) * c}
          className={cn("fill-none transition-[stroke-dashoffset] duration-700 ease-out", v === 100 ? "stroke-emerald-500" : "stroke-primary")}
        />
      </svg>
      <span className="absolute text-sm font-bold tabular-nums" role="img" aria-label={`${v}% complete`}>{v}%</span>
    </div>
  );
}
