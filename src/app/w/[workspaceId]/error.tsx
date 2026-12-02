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
        title="Waduh, something went wrong"
        description="We couldn't load this page. Check your connection and try again."
        action={
          <Button onClick={reset} variant="outline">
            <RotateCcw /> Try again
          </Button>
        }
      />
    </PageContainer>
  );
}
