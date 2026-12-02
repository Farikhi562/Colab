import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { GuideView } from "@/features/guide/guide-view";
import { ShowChecklistButton } from "@/features/guide/checklist";
import { getUserId } from "@/lib/auth";
import { listMyWorkspaces } from "@/lib/data/workspaces";

export const metadata: Metadata = {
  title: "Panduan Penggunaan",
  description: "Cara memakai Kolab langkah demi langkah untuk tim kompetisi mahasiswa.",
};

export default async function GuidePage() {
  const userId = await getUserId();
  const workspaceId = userId ? ((await listMyWorkspaces())[0]?.id ?? null) : null;
  return (
    <div className="mx-auto w-full max-w-[1080px] px-4 py-6 sm:px-6">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <Link href="/" aria-label="Beranda"><Logo /></Link>
        <Button asChild size="sm" variant="outline">
          <Link href={userId ? "/dashboard" : "/register"}>{userId ? "Kembali ke aplikasi" : "Mulai Gratis"}</Link>
        </Button>
      </header>
      <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Panduan Penggunaan</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">Dari bikin akun sampai berkas lomba terkumpul. Pilih topik di daftar isi, atau cari yang kamu butuhkan.</p>
      <div className="mb-8 mt-4">{userId && <ShowChecklistButton />}</div>
      <GuideView workspaceId={workspaceId} />
    </div>
  );
}
