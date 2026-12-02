import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { IconTile } from "@/components/ui/icon-picker";
import { AcceptInviteButton } from "@/features/workspace/components/accept-invite-button";
import { getProfile } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/constants";
import { formatDateTime } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { InvitePreview } from "@/lib/types";

export const metadata: Metadata = { title: "Gabung ruang kerja", robots: { index: false } };
export const dynamic = "force-dynamic";

const STATUS_COPY: Record<Exclude<InvitePreview["status"], "valid">, { emoji: string; title: string; text: string }> = {
  invalid: { emoji: "🔗", title: "Tautan undangan tidak ditemukan", text: "Cek lagi tautannya, atau minta yang baru ke timmu." },
  expired: { emoji: "⌛", title: "Undangan ini sudah kedaluwarsa", text: "Minta admin ruang kerja mengirim tautan baru." },
  revoked: { emoji: "🚫", title: "Undangan ini sudah dicabut", text: "Minta undangan baru ke admin ruang kerja." },
  used: { emoji: "✅", title: "Undangan ini sudah dipakai", text: "Tautan sekali pakai hanya berlaku sekali. Minta yang baru kalau perlu." },
};

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await createClient();
  const profile = await getProfile();
  const { data } = await supabase.rpc("get_invite_preview", { _token: token });
  const preview = (Array.isArray(data) ? data[0] : null) as InvitePreview | null;
  const status = preview?.status ?? "invalid";
  const next = encodeURIComponent(`/invite/${token}`);

  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden px-5 py-10">
      <div className="bg-dots pointer-events-none absolute inset-0 opacity-60" aria-hidden />
      <div className="relative w-full max-w-md">
        <div className="mb-8 flex justify-center"><Logo /></div>
        <div className="rounded-3xl border bg-card p-7 text-center shadow-lift animate-fade-up">
          {status !== "valid" || !preview ? (
            <>
              <span className="text-4xl" aria-hidden>{STATUS_COPY[status as keyof typeof STATUS_COPY].emoji}</span>
              <h1 className="mt-3 text-xl font-extrabold">{STATUS_COPY[status as keyof typeof STATUS_COPY].title}</h1>
              <p className="mt-1.5 text-sm text-muted-foreground">{STATUS_COPY[status as keyof typeof STATUS_COPY].text}</p>
              <Button asChild variant="outline" className="mt-6"><Link href="/dashboard">Ke beranda</Link></Button>
            </>
          ) : (
            <>
              <div className="flex justify-center">
                <IconTile icon={preview.workspace_icon ?? "🚀"} color={preview.workspace_color ?? "violet"} size="xl" />
              </div>
              <p className="mt-4 text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">{preview.inviter_name || "Rekan setim"}</span> mengundangmu bergabung ke
              </p>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight">{preview.workspace_name}</h1>
              <p className="mt-2 text-[13px] text-muted-foreground">
                {preview.member_count} anggota · Kamu akan bergabung sebagai <span className="font-semibold text-foreground">{ROLE_LABEL[preview.role ?? "member"]}</span>
              </p>
              <div className="mt-7">
                {preview.already_member ? (
                  <>
                    <p className="mb-3 text-sm font-semibold text-accent-foreground">Kamu sudah ada di ruang kerja ini 🎉</p>
                    <Button asChild size="lg" className="w-full"><Link href={`/w/${preview.workspace_id}`}>Buka ruang kerja</Link></Button>
                  </>
                ) : profile ? (
                  <>
                    <AcceptInviteButton token={token} />
                    <p className="mt-3 text-xs text-muted-foreground">
                      Masuk sebagai {profile.email}
                      {preview.email_restricted && " · undangan ini untuk email tertentu"}
                    </p>
                  </>
                ) : (
                  <div className="flex flex-col gap-2">
                    <Button asChild size="lg"><Link href={`/register?next=${next}`}>Buat akun untuk bergabung</Link></Button>
                    <Button asChild variant="outline" size="lg"><Link href={`/login?next=${next}`}>Saya sudah punya akun</Link></Button>
                  </div>
                )}
              </div>
              <p className="mt-5 text-xs text-muted-foreground">Undangan berakhir {formatDateTime(preview.expires_at)}</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
