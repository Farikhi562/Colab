"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Camera, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { profileSchema } from "@/lib/validation";
import { updateProfileAction } from "./actions";

const MAX_BYTES = 2 * 1024 * 1024;
const TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

export function ProfileForm({ profile }: { profile: Profile }) {
  const [uploading, setUploading] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const form = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: profile.full_name, avatarUrl: profile.avatar_url ?? "" },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const avatarUrl = form.watch("avatarUrl");
  const fullName = form.watch("fullName");

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!TYPES.includes(file.type)) return void toast.error("Pilih gambar PNG, JPG, WEBP, atau GIF.");
    if (file.size > MAX_BYTES) return void toast.error("Gambar maksimal 2 MB.");
    setUploading(true);
    const supabase = createClient();
    const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
    const path = `${profile.id}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("avatars").upload(path, file, { contentType: file.type, upsert: false });
    if (error) {
      setUploading(false);
      return void toast.error("Unggah gagal. Apakah bucket avatars sudah disiapkan? Lihat SUPABASE_SETUP.md.");
    }
    const { data } = supabase.storage.from("avatars").getPublicUrl(path);
    form.setValue("avatarUrl", data.publicUrl, { shouldDirty: true });
    const res = await updateProfileAction({ fullName: form.getValues("fullName"), avatarUrl: data.publicUrl });
    setUploading(false);
    if (!res.ok) return void toast.error(res.error);
    form.reset({ fullName: form.getValues("fullName"), avatarUrl: data.publicUrl });
    toast.success("Avatar diperbarui");
  }

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await updateProfileAction(values);
    if (!res.ok) return void toast.error(res.error);
    toast.success("Profil tersimpan");
    form.reset({ fullName: values.fullName, avatarUrl: values.avatarUrl ?? "" });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
        <UserAvatar name={fullName} src={avatarUrl || null} seed={profile.id} size="xl" />
        <div className="flex flex-wrap gap-2">
          <input ref={fileRef} type="file" accept={TYPES.join(",")} className="sr-only" onChange={onFile} aria-label="Unggah avatar" />
          <Button type="button" variant="outline" loading={uploading} onClick={() => fileRef.current?.click()}>
            {!uploading && <Camera />} Unggah foto
          </Button>
          {avatarUrl && (
            <Button type="button" variant="ghost" onClick={() => form.setValue("avatarUrl", "", { shouldDirty: true })}>
              <Trash2 /> Hapus
            </Button>
          )}
          <p className="w-full text-xs text-muted-foreground">PNG, JPG, WEBP, atau GIF · maks 2 MB</p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nama lengkap" htmlFor="pf-name" error={errors.fullName?.message}>
          <Input id="pf-name" autoComplete="name" aria-invalid={!!errors.fullName} {...form.register("fullName")} />
        </Field>
        <Field label="Email" htmlFor="pf-email" hint="Email untuk masuk. Dikelola oleh akunmu.">
          <Input id="pf-email" value={profile.email} readOnly disabled />
        </Field>
      </div>
      <p className="text-[13px] text-muted-foreground">Anggota sejak {formatDate(profile.created_at, "d MMMM yyyy")}</p>
      <Button type="submit" loading={isSubmitting} disabled={!isDirty} className="self-start">Simpan profil</Button>
    </form>
  );
}
