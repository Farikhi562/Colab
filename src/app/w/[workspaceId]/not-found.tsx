import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageContainer } from "@/components/app-shell/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export default function NotFound() {
  return (
    <PageContainer>
      <EmptyState
        emoji="🧭"
        title="Tidak ditemukan"
        description="Halaman ini tidak ada, atau kamu tidak punya akses."
        action={<Button asChild variant="outline"><Link href="/dashboard">Kembali ke beranda</Link></Button>}
      />
    </PageContainer>
  );
}
