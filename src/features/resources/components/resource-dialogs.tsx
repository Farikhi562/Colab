"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Download, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { RESOURCE_CATEGORY, RESOURCE_CATEGORY_KEYS } from "@/lib/constants";
import { fileKind } from "@/lib/files";
import type { Resource, ResourceCategory } from "@/lib/types";
import { linkSchema, resourceEditSchema } from "@/lib/validation";
import { addLinkAction, getFileUrlAction, updateResourceAction } from "../actions";

export async function downloadResource(r: Resource) {
  const res = await getFileUrlAction(r.id, "download");
  if (!res.ok) return void toast.error(res.error);
  const a = document.createElement("a");
  a.href = res.data.url;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function PreviewDialog({ resource, onOpenChange }: { resource: Resource | null; onOpenChange: (o: boolean) => void }) {
  const [url, setUrl] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    setUrl(null);
    setError(null);
    if (!resource) return;
    let cancelled = false;
    getFileUrlAction(resource.id, "preview").then((res) => {
      if (cancelled) return;
      if (res.ok) setUrl(res.data.url);
      else setError(res.error);
    });
    return () => {
      cancelled = true;
    };
  }, [resource]);
  const kind = fileKind(resource?.file_name);
  return (
    <Dialog open={resource !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="truncate">{resource?.title}</DialogTitle>
          <DialogDescription className="truncate">{resource?.file_name}</DialogDescription>
        </DialogHeader>
        <DialogBody className="p-0 sm:px-6 sm:pb-4">
          <div className="grid h-[70dvh] place-items-center overflow-hidden bg-muted/50 sm:rounded-xl">
            {error ? (
              <p className="text-sm text-destructive">{error}</p>
            ) : !url ? (
              <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Loading preview" />
            ) : kind === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt={resource?.title ?? "Preview"} className="max-h-full max-w-full object-contain" />
            ) : (
              <iframe src={url} title={`Preview of ${resource?.file_name}`} className="size-full border-0 bg-white" />
            )}
          </div>
        </DialogBody>
        <DialogFooter>
          {url && (
            <Button variant="ghost" asChild>
              <a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink /> Open in new tab</a>
            </Button>
          )}
          {resource && <Button onClick={() => downloadResource(resource)}><Download /> Download</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EditResourceDialog({
  resource, onOpenChange, onSaved,
}: { resource: Resource | null; onOpenChange: (o: boolean) => void; onSaved: (r: Resource) => void }) {
  const form = useForm({ resolver: zodResolver(resourceEditSchema), defaultValues: { title: "", description: "", category: "other" as string } });
  const { errors, isSubmitting } = form.formState;
  React.useEffect(() => {
    if (resource) form.reset({ title: resource.title, description: resource.description ?? "", category: resource.category });
  }, [resource, form]);
  const onSubmit = form.handleSubmit(async (values) => {
    if (!resource) return;
    const res = await updateResourceAction(resource.id, values);
    if (!res.ok) return void toast.error(res.error);
    toast.success("Saved");
    onSaved(res.data);
    onOpenChange(false);
  });
  return (
    <Dialog open={resource !== null} onOpenChange={(o) => !isSubmitting && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>Edit resource</DialogTitle>
            <DialogDescription>{resource?.kind === "file" ? resource.file_name : resource?.external_url}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <Field label="Name" htmlFor="er-title" error={errors.title?.message}>
              <Input id="er-title" autoFocus aria-invalid={!!errors.title} {...form.register("title")} />
            </Field>
            <Field label="Category" htmlFor="er-cat">
              <NativeSelect id="er-cat" {...form.register("category")}>
                {RESOURCE_CATEGORY_KEYS.map((c) => <option key={c} value={c}>{RESOURCE_CATEGORY[c].label}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Description" htmlFor="er-desc" optional error={errors.description?.message}>
              <Textarea id="er-desc" rows={3} {...form.register("description")} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>Cancel</Button>
            <Button type="submit" loading={isSubmitting}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function LinkDialog({
  open, onOpenChange, projectId, taskId = null, deliverableId = null, defaultCategory = "other", onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  projectId: string;
  taskId?: string | null;
  deliverableId?: string | null;
  defaultCategory?: ResourceCategory;
  onSaved: (r: Resource) => void;
}) {
  const form = useForm({ resolver: zodResolver(linkSchema), defaultValues: { title: "", url: "", description: "", category: defaultCategory as string } });
  const { errors, isSubmitting } = form.formState;
  const linkHost = (() => {
    try {
      return new URL(form.watch("url") ?? "").hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  })();
  React.useEffect(() => {
    if (open) form.reset({ title: "", url: "", description: "", category: defaultCategory });
  }, [open, form, defaultCategory]);
  const onSubmit = form.handleSubmit(async (values) => {
    const res = await addLinkAction({ ...values, projectId, taskId, deliverableId });
    if (!res.ok) return void toast.error(res.error);
    toast.success("Link saved");
    onSaved(res.data);
    onOpenChange(false);
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !isSubmitting && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>Add a link</DialogTitle>
            <DialogDescription>Save a Figma file, Google Doc, repo, paper or any reference. Links open in a new tab.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <Field label="URL" htmlFor="ln-url" error={errors.url?.message}>
              <Input
                id="ln-url"
                type="url"
                inputMode="url"
                autoFocus
                placeholder="https://"
                aria-invalid={!!errors.url}
                {...form.register("url")}
              />
            </Field>
            <Field label="Title" htmlFor="ln-title" optional error={errors.title?.message} hint="Leave empty to use the website name.">
              <Input id="ln-title" placeholder={linkHost || "Figma prototype v2"} aria-invalid={!!errors.title} {...form.register("title")} />
            </Field>
            <Field label="Category" htmlFor="ln-cat">
              <NativeSelect id="ln-cat" {...form.register("category")}>
                {RESOURCE_CATEGORY_KEYS.map((c) => <option key={c} value={c}>{RESOURCE_CATEGORY[c].label}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Description" htmlFor="ln-desc" optional>
              <Textarea id="ln-desc" rows={2} {...form.register("description")} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>Cancel</Button>
            <Button type="submit" loading={isSubmitting}>Save link</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
