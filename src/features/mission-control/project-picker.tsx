"use client";

import { useRouter } from "next/navigation";
import { NativeSelect } from "@/components/ui/input";

export function ProjectPicker({ workspaceId, value, projects }: { workspaceId: string; value: string; projects: { id: string; name: string }[] }) {
  const router = useRouter();
  return (
    <NativeSelect
      aria-label="Project"
      className="w-64 max-w-full"
      value={value}
      onChange={(e) => router.push(`/w/${workspaceId}/mission-control?project=${e.target.value}`)}
    >
      {projects.map((p) => (
        <option key={p.id} value={p.id}>{p.name}</option>
      ))}
    </NativeSelect>
  );
}
