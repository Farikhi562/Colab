"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { acceptInviteAction } from "../actions";

export function AcceptInviteButton({ token }: { token: string }) {
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  return (
    <>
      <Button
        size="lg"
        className="w-full"
        loading={pending}
        onClick={async () => {
          setPending(true);
          setError(null);
          const res = await acceptInviteAction(token);
          if (res && !res.ok) {
            setError(res.error);
            toast.error(res.error);
            setPending(false);
          }
        }}
      >
        Gabung ruang kerja
      </Button>
      {error && <p role="alert" className="mt-3 text-sm font-medium text-destructive">{error}</p>}
    </>
  );
}
