"use client";

import { useRouter } from "next/navigation";
import { NativeSelect } from "@/components/ui/input";

export function ContextPicker({ workspaceId, value, projects }: { workspaceId: string; value: string; projects: { id: string; name: string }[] }) {
  const router = useRouter();
  return (
    <NativeSelect
      aria-label="Konteks"
      className="w-64 max-w-full"
      value={value}
      onChange={(e) => router.push(`/w/${workspaceId}/companion${e.target.value ? `?project=${e.target.value}` : ""}`)}
    >
      <option value="">🙋 Personal (tugasku)</option>
      {projects.map((p) => <option key={p.id} value={p.id}>📁 {p.name}</option>)}
    </NativeSelect>
  );
}
