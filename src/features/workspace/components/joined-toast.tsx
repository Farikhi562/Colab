"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";

export function JoinedToast({ workspaceName }: { workspaceName: string }) {
  const router = useRouter();
  const pathname = usePathname();
  React.useEffect(() => {
    toast.success(`Selamat datang di ${workspaceName}! 🎉`, { description: "Kamu sudah bergabung dengan tim." });
    router.replace(pathname);
  }, [workspaceName, router, pathname]);
  return null;
}
