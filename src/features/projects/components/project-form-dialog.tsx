"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { IconPicker } from "@/components/ui/icon-picker";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { COMPETITION_CATEGORIES, PROJECT_ICONS, PROJECT_STATUS, PROJECT_STATUS_KEYS } from "@/lib/constants";
import { toDateTimeLocal } from "@/lib/dates";
import type { ColorKey, Project } from "@/lib/types";
import { projectSchema } from "@/lib/validation";
import { createProjectAction, updateProjectAction } from "../actions";

interface ProjectFormDialogProps {
  workspaceId: string;
  project?: Project;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProjectFormDialog({ workspaceId, project, open, onOpenChange }: ProjectFormDialogProps) {
  const router = useRouter();
  const isEdit = Boolean(project);
  const defaults = React.useMemo(
    () => ({
      name: project?.name ?? "",
      competitionName: project?.competition_name ?? "",
      category: project?.category ?? "",
      organizer: project?.organizer ?? "",
      description: project?.description ?? "",
      icon: project?.icon ?? "🏆",
      color: (project?.color ?? "violet") as string,
      registrationDeadline: toDateTimeLocal(project?.registration_deadline),
      submissionDeadline: toDateTimeLocal(project?.submission_deadline),
      status: (project?.status ?? "planning") as string,
    }),
    [project],
  );
  const form = useForm({ resolver: zodResolver(projectSchema), defaultValues: defaults });
  const { errors, isSubmitting } = form.formState;
  const icon = form.watch("icon");
  const color = form.watch("color") as ColorKey;

  React.useEffect(() => {
    if (open) form.reset(defaults);
  }, [open, defaults, form]);

  const onSubmit = form.handleSubmit(async (values) => {
    const res = isEdit
      ? await updateProjectAction(workspaceId, project!.id, values)
      : await createProjectAction(workspaceId, values);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(res.message ?? "Saved");
    onOpenChange(false);
    if (!isEdit && res.data && typeof res.data === "object" && "id" in res.data) {
      router.push(`/w/${workspaceId}/projects/${res.data.id}`);
    } else {
      router.refresh();
    }
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !isSubmitting && onOpenChange(o)}>
      <DialogContent className="sm:max-w-2xl">
        <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{isEdit ? "Edit project" : "New competition project"}</DialogTitle>
            <DialogDescription>
              {isEdit ? "Update competition details and deadlines." : "Set up the basics. You can always change these later."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-5">
            <div className="flex items-start gap-4">
              <IconPicker
                icon={icon}
                color={color}
                icons={PROJECT_ICONS}
                onChange={(v) => {
                  form.setValue("icon", v.icon, { shouldDirty: true });
                  form.setValue("color", v.color, { shouldDirty: true });
                }}
                label="Project icon and color"
              />
              <Field label="Project name" htmlFor="p-name" error={errors.name?.message} className="flex-1">
                <Input id="p-name" placeholder="GEMASTIK XIX — Pengembangan Bisnis TIK" autoFocus aria-invalid={!!errors.name} {...form.register("name")} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Competition" htmlFor="p-comp" optional error={errors.competitionName?.message}>
                <Input id="p-comp" placeholder="GEMASTIK XIX" {...form.register("competitionName")} />
              </Field>
              <Field label="Category" htmlFor="p-cat" optional error={errors.category?.message}>
                <Input id="p-cat" list="competition-categories" placeholder="Business Plan / ICT" {...form.register("category")} />
                <datalist id="competition-categories">
                  {COMPETITION_CATEGORIES.map((c) => <option key={c} value={c} />)}
                </datalist>
              </Field>
              <Field label="Organizer" htmlFor="p-org" optional error={errors.organizer?.message}>
                <Input id="p-org" placeholder="Puspresnas" {...form.register("organizer")} />
              </Field>
              <Field label="Status" htmlFor="p-status">
                <NativeSelect id="p-status" {...form.register("status")}>
                  {PROJECT_STATUS_KEYS.map((s) => <option key={s} value={s}>{PROJECT_STATUS[s].label}</option>)}
                </NativeSelect>
              </Field>
              <Field label="Registration deadline" htmlFor="p-reg" optional error={errors.registrationDeadline?.message}>
                <Input id="p-reg" type="datetime-local" {...form.register("registrationDeadline")} />
              </Field>
              <Field label="Submission deadline" htmlFor="p-sub" optional error={errors.submissionDeadline?.message}>
                <Input id="p-sub" type="datetime-local" aria-invalid={!!errors.submissionDeadline} {...form.register("submissionDeadline")} />
              </Field>
            </div>
            <Field label="Description" htmlFor="p-desc" optional error={errors.description?.message}>
              <Textarea id="p-desc" rows={3} placeholder="What are you building? Any key requirements from the guidebook?" {...form.register("description")} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>Cancel</Button>
            <Button type="submit" loading={isSubmitting}>{isEdit ? "Save changes" : "Create project"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
