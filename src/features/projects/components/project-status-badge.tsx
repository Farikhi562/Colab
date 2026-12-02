import { Badge } from "@/components/ui/badge";
import { PROJECT_STATUS } from "@/lib/constants";
import type { ProjectStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ProjectStatusBadge({ status, className }: { status: ProjectStatus; className?: string }) {
  const s = PROJECT_STATUS[status];
  return (
    <Badge className={cn(s.className, className)}>
      <span className={cn("size-1.5 rounded-full", s.dot)} />
      {s.label}
    </Badge>
  );
}
