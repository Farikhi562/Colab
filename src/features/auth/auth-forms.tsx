"use client";

import * as React from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from "@/lib/validation";
import { requestPasswordResetAction, signInAction, signUpAction, updatePasswordAction } from "./actions";

function PasswordInput(props: React.ComponentProps<typeof Input>) {
  const [show, setShow] = React.useState(false);
  return (
    <div className="relative">
      <Input {...props} type={show ? "text" : "password"} className="pr-10" />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground hover:text-foreground"
        aria-label={show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 px-3.5 py-2.5 text-sm font-medium text-destructive">
      {message}
    </div>
  );
}

export function LoginForm({ next, initialError }: { next?: string; initialError?: string }) {
  const [error, setError] = React.useState<string | null>(initialError ?? null);
  const form = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const res = await signInAction(values, next);
    if (res && !res.ok) setError(res.error);
  });

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <FormError message={error} />
      <Field label="Email" htmlFor="email" error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" placeholder="kamu@kampus.ac.id" aria-invalid={!!errors.email} {...form.register("email")} />
      </Field>
      <Field label="Kata sandi" htmlFor="password" error={errors.password?.message} className="relative">
        <Link href="/forgot-password" className="absolute right-0 top-0 text-xs font-semibold text-primary hover:underline">
          Lupa kata sandi?
        </Link>
        <PasswordInput id="password" autoComplete="current-password" placeholder="••••••••" aria-invalid={!!errors.password} {...form.register("password")} />
      </Field>
      <Button type="submit" size="lg" loading={isSubmitting} className="mt-1">
        Masuk
      </Button>
    </form>
  );
}

export function RegisterForm({ next }: { next?: string }) {
  const [error, setError] = React.useState<string | null>(null);
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  const form = useForm({ resolver: zodResolver(registerSchema), defaultValues: { fullName: "", email: "", password: "" } });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const res = await signUpAction(values, next);
    if (!res) return;
    if (!res.ok) setError(res.error);
    else if (res.data.needsConfirmation) setSentTo(res.data.email);
  });

  if (sentTo) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-6 text-center shadow-soft animate-pop">
        <span className="grid size-12 place-items-center rounded-2xl bg-accent text-accent-foreground">
          <MailCheck className="size-6" />
        </span>
        <h2 className="text-lg font-bold">Cek email kamu ✉️</h2>
        <p className="text-sm text-muted-foreground">
          Kami sudah mengirim tautan konfirmasi ke <span className="font-semibold text-foreground">{sentTo}</span>. Klik tautannya untuk mengaktifkan akunmu.
        </p>
        <Button variant="outline" asChild className="mt-2">
          <Link href="/login">Kembali ke halaman masuk</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <FormError message={error} />
      <Field label="Nama lengkap" htmlFor="fullName" error={errors.fullName?.message}>
        <Input id="fullName" autoComplete="name" placeholder="Raka Aditya" aria-invalid={!!errors.fullName} {...form.register("fullName")} />
      </Field>
      <Field label="Email" htmlFor="email" error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" placeholder="kamu@kampus.ac.id" aria-invalid={!!errors.email} {...form.register("email")} />
      </Field>
      <Field label="Kata sandi" htmlFor="password" error={errors.password?.message} hint="Minimal 8 karakter, berisi huruf dan angka.">
        <PasswordInput id="password" autoComplete="new-password" placeholder="Buat kata sandi" aria-invalid={!!errors.password} {...form.register("password")} />
      </Field>
      <Button type="submit" size="lg" loading={isSubmitting} className="mt-1">
        Buat akun
      </Button>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [sent, setSent] = React.useState(false);
  const form = useForm({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: "" } });
  const { errors, isSubmitting } = form.formState;
  const onSubmit = form.handleSubmit(async (values) => {
    const res = await requestPasswordResetAction(values);
    if (!res.ok) toast.error(res.error);
    else setSent(true);
  });
  if (sent) {
    return (
      <div className="rounded-2xl border bg-card p-5 text-sm shadow-soft">
        Kalau ada akun dengan email itu, tautan atur ulang sedang dikirim. Cek kotak masuk (dan folder spam).
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <Field label="Email" htmlFor="email" error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...form.register("email")} />
      </Field>
      <Button type="submit" size="lg" loading={isSubmitting}>Kirim tautan</Button>
    </form>
  );
}

export function ResetPasswordForm() {
  const [error, setError] = React.useState<string | null>(null);
  const form = useForm({ resolver: zodResolver(resetPasswordSchema), defaultValues: { password: "", confirm: "" } });
  const { errors, isSubmitting } = form.formState;
  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const res = await updatePasswordAction(values);
    if (res && !res.ok) setError(res.error);
  });
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <FormError message={error} />
      <Field label="Kata sandi baru" htmlFor="password" error={errors.password?.message}>
        <PasswordInput id="password" autoComplete="new-password" aria-invalid={!!errors.password} {...form.register("password")} />
      </Field>
      <Field label="Ulangi kata sandi" htmlFor="confirm" error={errors.confirm?.message}>
        <PasswordInput id="confirm" autoComplete="new-password" aria-invalid={!!errors.confirm} {...form.register("confirm")} />
      </Field>
      <Button type="submit" size="lg" loading={isSubmitting}>Perbarui kata sandi</Button>
    </form>
  );
}
