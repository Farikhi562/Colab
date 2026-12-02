"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { IconPicker } from "@/components/ui/icon-picker";
import { Input, Textarea } from "@/components/ui/input";
import { WORKSPACE_ICONS } from "@/lib/constants";
import type { ColorKey, Workspace } from "@/lib/types";
import { workspaceSchema } from "@/lib/validation";
import { createWorkspaceAction, updateWorkspaceAction } from "../actions";

interface WorkspaceFormProps {
  workspace?: Workspace;
  readOnly?: boolean;
  submitLabel?: string;
  onCreated?: (id: string) => void;
}

export function WorkspaceForm({ workspace, readOnly, submitLabel, onCreated }: WorkspaceFormProps) {
  const defaults = React.useMemo(
    () => ({ name: workspace?.name ?? "", description: workspace?.description ?? "", icon: workspace?.icon ?? "🚀", color: (workspace?.color ?? "violet") as string }),
    [workspace],
  );
  const form = useForm({ resolver: zodResolver(workspaceSchema), defaultValues: defaults });
  const { errors, isSubmitting, isDirty } = form.formState;
  const icon = form.watch("icon");
  const color = form.watch("color") as ColorKey;

  const onSubmit = form.handleSubmit(async (values) => {
    if (workspace) {
      const res = await updateWorkspaceAction(workspace.id, values);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Ruang kerja diperbarui");
      form.reset(values as typeof defaults);
    } else {
      const res = await createWorkspaceAction(values);
      if (!res.ok) return void toast.error(res.error);
      onCreated?.(res.data.id);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      <fieldset disabled={readOnly} className="flex flex-col gap-5">
        <div className="flex items-start gap-4">
          {readOnly ? (
            <span className="grid size-16 place-items-center rounded-2xl bg-primary-soft text-3xl">{icon}</span>
          ) : (
            <IconPicker
              icon={icon}
              color={color}
              icons={WORKSPACE_ICONS}
              onChange={(v) => {
                form.setValue("icon", v.icon, { shouldDirty: true });
                form.setValue("color", v.color, { shouldDirty: true });
              }}
              label="Ikon dan warna ruang kerja"
            />
          )}
          <Field label="Nama ruang kerja" htmlFor="ws-name" error={errors.name?.message} className="flex-1">
            <Input id="ws-name" placeholder="NEXA Competition Team" autoFocus={!workspace} aria-invalid={!!errors.name} {...form.register("name")} />
          </Field>
        </div>
        <Field label="Deskripsi" htmlFor="ws-desc" optional error={errors.description?.message}>
          <Textarea id="ws-desc" rows={2} placeholder="Tim kompetisi Informatika angkatan 2023 🚀" {...form.register("description")} />
        </Field>
      </fieldset>
      {!readOnly && (
        <Button type="submit" loading={isSubmitting} disabled={workspace ? !isDirty : false} className="self-start" size={workspace ? "default" : "lg"}>
          {submitLabel ?? (workspace ? "Simpan perubahan" : "Buat ruang kerja")}
        </Button>
      )}
    </form>
  );
}
