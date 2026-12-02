"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Circle, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Only a per-browser display preference; progress itself comes from real data.
const KEY = "kolab:checklist-hidden";

export interface ChecklistItem {
  label: string;
  done: boolean;
  href: string;
}

export function OnboardingChecklist({ items }: { items: ChecklistItem[] }) {
  const [hidden, setHidden] = React.useState(true);
  React.useEffect(() => setHidden(localStorage.getItem(KEY) === "1"), []);
  const done = items.filter((i) => i.done).length;
  if (hidden || done === items.length) return null;

  return (
    <section aria-label="Daftar langkah awal" className="mb-6 rounded-3xl border bg-card p-5 shadow-soft">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-extrabold">Mulai perjalanan timmu!</h2>
          <p className="text-xs text-muted-foreground">
            {done} dari {items.length} langkah selesai · <Link href="/panduan" className="font-semibold text-primary">Baca panduan</Link>
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Sembunyikan daftar"
          onClick={() => {
            localStorage.setItem(KEY, "1");
            setHidden(true);
          }}
        >
          <X />
        </Button>
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {items.map((item) => (
          <li key={item.label}>
            <Link href={item.href} className={cn("flex h-full items-center gap-2 rounded-2xl border p-3 text-sm font-semibold hover:border-primary", item.done && "text-muted-foreground line-through")}>
              {item.done ? <CheckCircle2 className="size-4 shrink-0 text-emerald-600" /> : <Circle className="size-4 shrink-0 text-primary" />}
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ShowChecklistButton() {
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      onClick={() => {
        localStorage.removeItem(KEY);
        toast.success("Daftar langkah awal akan tampil lagi di Ringkasan.");
      }}
    >
      Tampilkan lagi daftar langkah awal
    </Button>
  );
}
