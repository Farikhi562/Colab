"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

/** Accepts a full invite link or just its token. */
function inviteToken(value: string) {
  const text = value.trim();
  const token = text.match(/\/invite\/([^/?#\s]+)/)?.[1] ?? text;
  return /^[A-Za-z0-9_-]{20,}$/.test(token) ? token : null;
}

export function JoinInviteForm() {
  const router = useRouter();
  const [value, setValue] = React.useState("");
  const [error, setError] = React.useState<string>();

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const token = inviteToken(value);
    if (!token) return setError("Link undangan tidak dikenali.");
    router.push(`/invite/${token}`);
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      <Field label="Punya link undangan?" htmlFor="invite-link" error={error}>
        <Input
          id="invite-link"
          placeholder="Tempel link undangan di sini"
          value={value}
          aria-invalid={!!error}
          onChange={(e) => {
            setValue(e.target.value);
            setError(undefined);
          }}
        />
      </Field>
      <Button type="submit" variant="outline">Gabung ke tim</Button>
    </form>
  );
}
