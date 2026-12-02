"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageContainer } from "@/components/app-shell/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export default function WorkspaceError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <PageContainer>
      <EmptyState
        emoji="😵‍💫"
        title="Waduh, ada yang salah"
        description="Halaman ini gagal dimuat. Cek koneksimu lalu coba lagi."
        action={
          <Button onClick={reset} variant="outline">
            <RotateCcw /> Coba lagi
          </Button>
        }
      />
    </PageContainer>
  );
}
