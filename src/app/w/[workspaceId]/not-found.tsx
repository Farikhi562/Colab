import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageContainer } from "@/components/app-shell/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export default function NotFound() {
  return (
    <PageContainer>
      <EmptyState
        emoji="🧭"
        title="Not found"
        description="This page doesn't exist, or you don't have access to it."
        action={<Button asChild variant="outline"><Link href="/dashboard">Back to dashboard</Link></Button>}
      />
    </PageContainer>
  );
}
