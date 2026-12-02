"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import type { AccountPreferences } from "@/lib/types";
import { updateAccountPreferencesAction } from "./actions";

const ITEMS = [
  ["taskAssignments", "Tugas baru ditugaskan ke saya"], ["taskMentions", "Saya disebut di komentar tugas"],
  ["messageMentions", "Saya disebut di chat"], ["taskComments", "Komentar baru di tugas saya"],
  ["projectActivity", "Perubahan status tugas di ruang kerja"], ["deadlineReminders", "Pengingat tenggat tugas dan proyek"],
  ["milestoneReminders", "Pengingat tenggat milestone"],
] as const;

export function AccountPreferencesForm({ initial }: { initial: AccountPreferences }) {
  const [value, setValue] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  const dirty = JSON.stringify(value) !== JSON.stringify(initial);
  const save = async () => {
    setBusy(true);
    const result = await updateAccountPreferencesAction(value);
    setBusy(false);
    if (!result.ok) return void toast.error(result.error);
    document.cookie = `app_theme=${value.theme}; path=/; max-age=31536000; samesite=lax`;
    const dark = value.theme === "dark" || (value.theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.dataset.theme = value.theme;
    toast.success("Preferensi tersimpan");
    window.location.reload();
  };
  return <div className="flex flex-col gap-6">
    <label className="grid gap-2 text-sm font-semibold sm:max-w-xs">Tema aplikasi
      <NativeSelect value={value.theme} onChange={(e) => setValue((v) => ({ ...v, theme: e.target.value as AccountPreferences["theme"] }))}>
        <option value="system">Ikuti perangkat</option><option value="light">Terang</option><option value="dark">Gelap</option>
      </NativeSelect>
    </label>
    <div><h3 className="text-sm font-bold">Notifikasi dalam aplikasi</h3><p className="mt-1 text-xs text-muted-foreground">Pengaturan ini mengontrol notifikasi di dalam aplikasi, bukan email.</p>
      <div className="mt-3 divide-y rounded-xl border">{ITEMS.map(([key, label]) => <label key={key} className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3 text-sm"><span>{label}</span><input type="checkbox" className="size-4 accent-primary" checked={value.notifications[key]} onChange={(e) => setValue((v) => ({ ...v, notifications: { ...v.notifications, [key]: e.target.checked } }))} /></label>)}</div>
    </div>
    <Button onClick={save} loading={busy} disabled={!dirty} className="self-start">Simpan preferensi</Button>
  </div>;
}
