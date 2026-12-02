"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Copy, Link2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect } from "@/components/ui/input";
import { formatDateTime } from "@/lib/dates";
import type { WorkspaceRole } from "@/lib/types";
import { inviteSchema } from "@/lib/validation";
import { createInviteAction } from "../actions";

export function CopyField({ value, label = "Tautan undangan" }: { value: string; label?: string }) {
  const [copied, setCopied] = React.useState(false);
  return (
    <div className="flex gap-2">
      <Input readOnly value={value} aria-label={label} onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
      <Button
        type="button"
        variant={copied ? "secondary" : "default"}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            toast.success("Tautan disalin — bagikan ke timmu");
            setTimeout(() => setCopied(false), 2000);
          } catch {
            toast.error("Gagal menyalin. Pilih tautannya lalu salin manual.");
          }
        }}
      >
        {copied ? <Check /> : <Copy />} {copied ? "Tersalin" : "Salin"}
      </Button>
    </div>
  );
}

/** Inline invite creator (used in dialog and onboarding). */
export function InviteForm({ workspaceId, callerRole, onCreated }: { workspaceId: string; callerRole: WorkspaceRole; onCreated?: (url: string) => void }) {
  const [result, setResult] = React.useState<{ url: string; expiresAt: string } | null>(null);
  const form = useForm({
    resolver: zodResolver(inviteSchema),
    defaultValues: { workspaceId, role: "member" as "admin" | "member", email: "", expiresInHours: 168 as number },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await createInviteAction(values);
    if (!res.ok) return void toast.error(res.error);
    setResult(res.data);
    onCreated?.(res.data.url);
  });

  if (result) {
    return (
      <div className="flex flex-col gap-3 animate-pop">
        <div className="flex items-center gap-2 text-sm font-semibold text-accent-foreground">
          <span className="grid size-6 place-items-center rounded-full bg-accent"><Check className="size-3.5" /></span>
          Tautan undangan siap
        </div>
        <CopyField value={result.url} />
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="mt-px size-3.5 shrink-0" />
          Demi keamanan, tautan ini hanya ditampilkan sekali. Berakhir {formatDateTime(result.expiresAt)}.
        </p>
        <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => { setResult(null); form.reset(); }}>
          <Link2 /> Buat tautan lain
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Peran" htmlFor="inv-role">
          <NativeSelect id="inv-role" {...form.register("role")}>
            <option value="member">Anggota — mengerjakan tugas</option>
            <option value="admin" disabled={callerRole !== "owner"}>Admin — mengelola tim & proyek{callerRole !== "owner" ? " (khusus pemilik)" : ""}</option>
          </NativeSelect>
        </Field>
        <Field label="Berakhir dalam" htmlFor="inv-exp">
          <NativeSelect id="inv-exp" {...form.register("expiresInHours")}>
            <option value={24}>1 hari</option>
            <option value={72}>3 hari</option>
            <option value={168}>7 hari</option>
            <option value={720}>30 hari</option>
          </NativeSelect>
        </Field>
      </div>
      <Field
        label="Batasi ke email"
        optional
        htmlFor="inv-email"
        error={errors.email?.message}
        hint="Kosongkan untuk tautan tim yang bisa dipakai ulang. Jika diisi email, tautan berlaku sekali dan hanya untuk akun itu."
      >
        <Input id="inv-email" type="email" placeholder="teammate@kampus.ac.id" aria-invalid={!!errors.email} {...form.register("email")} />
      </Field>
      <Button type="submit" loading={isSubmitting} className="self-start">
        <Link2 /> Buat tautan undangan
      </Button>
    </form>
  );
}

export function InviteDialog({ workspaceId, callerRole, open, onOpenChange }: { workspaceId: string; callerRole: WorkspaceRole; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [key, setKey] = React.useState(0);
  React.useEffect(() => {
    if (open) setKey((k) => k + 1);
  }, [open]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Undang teman</DialogTitle>
          <DialogDescription>Buat tautan aman lalu bagikan di chat timmu.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <InviteForm key={key} workspaceId={workspaceId} callerRole={callerRole} />
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Selesai</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
