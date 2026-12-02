"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Hash } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import type { Channel } from "@/lib/types";
import { channelSchema } from "@/lib/validation";
import { createChannelAction, updateChannelAction } from "../actions";

export function ChannelDialog({
  workspaceId, channel, open, onOpenChange,
}: { workspaceId: string; channel?: Channel; open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const defaults = React.useMemo(() => ({ name: channel?.name ?? "", description: channel?.description ?? "" }), [channel]);
  const form = useForm({ resolver: zodResolver(channelSchema), defaultValues: defaults });
  const { errors, isSubmitting } = form.formState;
  React.useEffect(() => {
    if (open) form.reset(defaults);
  }, [open, defaults, form]);
  const nameLocked = Boolean(channel?.is_default);

  const onSubmit = form.handleSubmit(async (values) => {
    if (channel) {
      const res = await updateChannelAction(workspaceId, channel.id, values);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Kanal diperbarui");
      onOpenChange(false);
      router.refresh();
    } else {
      const res = await createChannelAction(workspaceId, values);
      if (!res.ok) return void toast.error(res.error);
      toast.success(res.message ?? "Kanal dibuat");
      onOpenChange(false);
      router.push(`/w/${workspaceId}/chat/${res.data.id}`);
    }
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !isSubmitting && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{channel ? "Ubah kanal" : "Kanal baru"}</DialogTitle>
            <DialogDescription>Kanal terlihat oleh semua orang di ruang kerja ini.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <Field label="Nama" htmlFor="ch-name" error={errors.name?.message} hint={nameLocked ? "Kanal bawaan tidak bisa diganti namanya." : "Huruf kecil, angka, dan tanda hubung, mis. ui-ux"}>
              <div className="relative">
                <Hash className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="ch-name" className="pl-9" autoFocus={!channel} disabled={nameLocked} placeholder="brainstorming" aria-invalid={!!errors.name} {...form.register("name")} />
              </div>
            </Field>
            <Field label="Deskripsi" htmlFor="ch-desc" optional error={errors.description?.message}>
              <Textarea id="ch-desc" rows={2} placeholder="Kanal ini untuk bahas apa?" {...form.register("description")} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>Batal</Button>
            <Button type="submit" loading={isSubmitting}>{channel ? "Simpan" : "Buat kanal"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
