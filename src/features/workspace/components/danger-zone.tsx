"use client";

import * as React from "react";
import { LogOut, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { WorkspaceRole } from "@/lib/types";
import { deleteWorkspaceAction, leaveWorkspaceAction } from "../actions";

export function DangerZone({ workspaceId, workspaceName, role }: { workspaceId: string; workspaceName: string; role: WorkspaceRole }) {
  const [confirm, setConfirm] = React.useState<"leave" | "delete" | null>(null);
  return (
    <section className="rounded-2xl border border-destructive/20 bg-card shadow-soft">
      <header className="border-b border-destructive/15 px-5 py-4">
        <h2 className="font-bold text-destructive">Danger zone</h2>
      </header>
      <div className="flex flex-col divide-y">
        {role !== "owner" && (
          <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
            <div className="flex-1">
              <p className="text-sm font-semibold">Leave workspace</p>
              <p className="text-[13px] text-muted-foreground">You&apos;ll lose access to its projects. Your tasks become unassigned.</p>
            </div>
            <Button variant="outline" onClick={() => setConfirm("leave")}><LogOut /> Leave</Button>
          </div>
        )}
        {role === "owner" && (
          <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
            <div className="flex-1">
              <p className="text-sm font-semibold">Delete workspace</p>
              <p className="text-[13px] text-muted-foreground">Permanently deletes all projects, tasks, milestones and comments. To leave instead, transfer ownership from Members first.</p>
            </div>
            <Button variant="destructive" onClick={() => setConfirm("delete")}><Trash2 /> Delete</Button>
          </div>
        )}
      </div>
      <ConfirmDialog
        open={confirm === "leave"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Leave ${workspaceName}?`}
        description="You'll need a new invite to come back."
        confirmLabel="Leave workspace"
        destructive
        onConfirm={async () => {
          const res = await leaveWorkspaceAction(workspaceId);
          if (res && !res.ok) toast.error(res.error);
        }}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Delete this workspace?"
        description="This permanently deletes everything inside it for all members. This can't be undone."
        confirmText={workspaceName}
        confirmLabel="Delete forever"
        destructive
        onConfirm={async () => {
          const res = await deleteWorkspaceAction(workspaceId);
          if (res && !res.ok) toast.error(res.error);
        }}
      />
    </section>
  );
}
