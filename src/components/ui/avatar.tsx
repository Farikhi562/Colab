"use client";

import * as React from "react";
import * as AvatarPrimitive from "@radix-ui/react-avatar";
import { cn, initials } from "@/lib/utils";

const PALETTE = [
  "bg-violet-100 text-violet-700",
  "bg-sky-100 text-sky-700",
  "bg-emerald-100 text-emerald-700",
  "bg-orange-100 text-orange-700",
  "bg-pink-100 text-pink-700",
  "bg-amber-100 text-amber-800",
  "bg-indigo-100 text-indigo-700",
];

function hashIndex(seed: string, mod: number) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return Math.abs(h) % mod;
}

interface UserAvatarProps {
  name?: string | null;
  src?: string | null;
  seed?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}

const SIZES = { xs: "size-5 text-[9px]", sm: "size-7 text-[11px]", md: "size-9 text-xs", lg: "size-11 text-sm", xl: "size-20 text-2xl" };

export function UserAvatar({ name, src, seed, size = "md", className }: UserAvatarProps) {
  const color = PALETTE[hashIndex(seed ?? name ?? "?", PALETTE.length)];
  return (
    <AvatarPrimitive.Root
      className={cn("relative inline-flex shrink-0 overflow-hidden rounded-full ring-2 ring-card", SIZES[size], className)}
      title={name ?? undefined}
    >
      {src && <AvatarPrimitive.Image src={src} alt={name ?? "Avatar"} className="size-full object-cover" />}
      <AvatarPrimitive.Fallback className={cn("flex size-full items-center justify-center font-bold", color)} delayMs={src ? 400 : 0}>
        {initials(name)}
      </AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  );
}

export function AvatarStack({
  people,
  max = 4,
  size = "sm",
}: {
  people: { id: string; name: string; src?: string | null }[];
  max?: number;
  size?: UserAvatarProps["size"];
}) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <div className="flex -space-x-2">
      {shown.map((p) => (
        <UserAvatar key={p.id} name={p.name} src={p.src} seed={p.id} size={size} />
      ))}
      {rest > 0 && (
        <span className={cn("inline-flex items-center justify-center rounded-full bg-muted font-semibold text-muted-foreground ring-2 ring-card", SIZES[size ?? "sm"])}>
          +{rest}
        </span>
      )}
    </div>
  );
}
