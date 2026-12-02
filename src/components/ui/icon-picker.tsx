"use client";

import * as React from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { Check } from "lucide-react";
import { COLORS, COLOR_KEYS } from "@/lib/constants";
import type { ColorKey } from "@/lib/types";
import { cn } from "@/lib/utils";

export function IconTile({
  icon, color, size = "md", className,
}: { icon: string; color: ColorKey; size?: "sm" | "md" | "lg" | "xl"; className?: string }) {
  const s = { sm: "size-7 text-sm rounded-lg", md: "size-9 text-lg rounded-xl", lg: "size-12 text-2xl rounded-xl", xl: "size-16 text-3xl rounded-2xl" }[size];
  return (
    <span className={cn("inline-grid shrink-0 place-items-center ring-1 ring-inset", COLORS[color]?.bg ?? COLORS.violet.bg, COLORS[color]?.ring, s, className)} aria-hidden>
      {icon}
    </span>
  );
}

interface IconPickerProps {
  icon: string;
  color: ColorKey;
  icons: string[];
  onChange: (value: { icon: string; color: ColorKey }) => void;
  label?: string;
}

export function IconPicker({ icon, color, icons, onChange, label = "Choose icon and color" }: IconPickerProps) {
  return (
    <PopoverPrimitive.Root>
      <PopoverPrimitive.Trigger
        className="group relative rounded-2xl transition hover:scale-[1.03] focus-visible:ring-2"
        aria-label={label}
        type="button"
      >
        <IconTile icon={icon} color={color} size="xl" />
        <span className="absolute -bottom-1 -right-1 rounded-full border bg-card px-1.5 text-[10px] font-bold text-muted-foreground shadow-soft group-hover:text-primary">
          Edit
        </span>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          sideOffset={8}
          align="start"
          className="z-50 w-[288px] rounded-2xl border bg-popover p-3 shadow-lift data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Icon</p>
          <div className="grid grid-cols-8 gap-1">
            {icons.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => onChange({ icon: e, color })}
                className={cn("grid size-8 place-items-center rounded-lg text-lg transition hover:bg-muted", e === icon && "bg-primary-soft ring-1 ring-primary/40")}
                aria-label={`Icon ${e}`}
                aria-pressed={e === icon}
              >
                {e}
              </button>
            ))}
          </div>
          <p className="mt-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Color</p>
          <div className="flex flex-wrap gap-2">
            {COLOR_KEYS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onChange({ icon, color: c })}
                className={cn("grid size-7 place-items-center rounded-full ring-offset-2 transition hover:scale-110", COLORS[c].solid, c === color && "ring-2 ring-foreground/70")}
                aria-label={COLORS[c].label}
                aria-pressed={c === color}
              >
                {c === color && <Check className="size-3.5 text-white" strokeWidth={3} />}
              </button>
            ))}
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
