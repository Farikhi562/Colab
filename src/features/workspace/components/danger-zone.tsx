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
        <h2 className="font-bold text-destructive">Zona berbahaya</h2>
      </header>
      <div className="flex flex-col divide-y">
        {role !== "owner" && (
          <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
            <div className="flex-1">
              <p className="text-sm font-semibold">Keluar dari ruang kerja</p>
              <p className="text-[13px] text-muted-foreground">Kamu kehilangan akses ke proyek-proyeknya. Tugasmu jadi tanpa penanggung jawab.</p>
            </div>
            <Button variant="outline" onClick={() => setConfirm("leave")}><LogOut /> Keluar</Button>
          </div>
        )}
        {role === "owner" && (
          <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
            <div className="flex-1">
              <p className="text-sm font-semibold">Hapus ruang kerja</p>
              <p className="text-[13px] text-muted-foreground">Menghapus permanen semua proyek, tugas, milestone, dan komentar. Kalau hanya ingin keluar, pindahkan dulu kepemilikan dari menu Anggota.</p>
            </div>
            <Button variant="destructive" onClick={() => setConfirm("delete")}><Trash2 /> Hapus</Button>
          </div>
        )}
      </div>
      <ConfirmDialog
        open={confirm === "leave"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Keluar dari ${workspaceName}?`}
        description="Kamu perlu undangan baru untuk kembali."
        confirmLabel="Keluar dari ruang kerja"
        destructive
        onConfirm={async () => {
          const res = await leaveWorkspaceAction(workspaceId);
          if (res && !res.ok) toast.error(res.error);
        }}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Hapus ruang kerja ini?"
        description="Semua isinya dihapus permanen untuk seluruh anggota. Tidak bisa dibatalkan."
        confirmText={workspaceName}
        confirmLabel="Hapus selamanya"
        destructive
        onConfirm={async () => {
          const res = await deleteWorkspaceAction(workspaceId);
          if (res && !res.ok) toast.error(res.error);
        }}
      />
    </section>
  );
}
