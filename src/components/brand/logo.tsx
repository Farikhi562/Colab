import { APP_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <rect width="32" height="32" rx="9" fill="#6B5AE3" />
      <rect x="7" y="7" width="11" height="11" rx="3.5" fill="#fff" />
      <rect x="14" y="14" width="11" height="11" rx="3.5" fill="#C9EEDC" />
      <rect x="14" y="14" width="4" height="4" rx="1" fill="#6B5AE3" opacity="0.35" />
    </svg>
  );
}

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      {!compact && <span className="text-lg font-extrabold tracking-tight">{APP_NAME}</span>}
    </span>
  );
}
