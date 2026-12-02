"use client";

import * as React from "react";
import { Crown, Link2, MoreHorizontal, Shield, UserMinus, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROLE_DESCRIPTION, ROLE_LABEL } from "@/lib/constants";
import { formatDate, formatDateTime } from "@/lib/dates";
import type { Invite, Member, WorkspaceRole } from "@/lib/types";
import { cn } from "@/lib/utils";
import { removeMemberAction, revokeInviteAction, transferOwnershipAction, updateMemberRoleAction } from "../actions";
import { InviteDialog } from "./invite-dialog";

const ROLE_BADGE: Record<WorkspaceRole, string> = {
  owner: "bg-amber-50 text-amber-800 ring-amber-200",
  admin: "bg-violet-50 text-violet-700 ring-violet-200",
  member: "bg-slate-50 text-slate-600 ring-slate-200",
};

type Pending = { kind: "remove" | "transfer"; member: Member } | null;

export function MembersView({
  workspaceId, members, invites, currentUserId, role,
}: { workspaceId: string; members: Member[]; invites: Invite[]; currentUserId: string; role: WorkspaceRole }) {
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [pending, setPending] = React.useState<Pending>(null);
  const canManage = role === "owner" || role === "admin";

  async function changeRole(m: Member, next: WorkspaceRole) {
    const res = await updateMemberRoleAction(workspaceId, m.user_id, next);
    if (!res.ok) toast.error(res.error);
    else toast.success(`${m.profile.full_name} sekarang ${ROLE_LABEL[next].toLowerCase()}`);
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl border bg-card shadow-soft">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
          <div>
            <h2 className="font-bold">Anggota tim <span className="text-muted-foreground">· {members.length}</span></h2>
            <p className="text-[13px] text-muted-foreground">Semua orang di sini bisa melihat seluruh proyek di ruang kerja ini.</p>
          </div>
          {canManage && (
            <Button onClick={() => setInviteOpen(true)}>
              <UserPlus /> Undang
            </Button>
          )}
        </header>
        <ul className="divide-y">
          {members.map((m) => {
            const isMe = m.user_id === currentUserId;
            const canRemove = !isMe && m.role !== "owner" && (role === "owner" || (role === "admin" && m.role === "member"));
            const canChangeRole = role === "owner" && m.role !== "owner";
            return (
              <li key={m.user_id} className="flex items-center gap-3 px-5 py-3.5">
                <UserAvatar name={m.profile.full_name} src={m.profile.avatar_url} seed={m.user_id} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">
                    {m.profile.full_name || "Tanpa nama"} {isMe && <span className="font-medium text-muted-foreground">(kamu)</span>}
                  </p>
                  <p className="truncate text-[13px] text-muted-foreground">{m.profile.email}</p>
                </div>
                <span className="hidden text-xs text-muted-foreground md:block">Bergabung {formatDate(m.joined_at, "d MMM yyyy")}</span>
                <Badge className={cn(ROLE_BADGE[m.role], "gap-1")}>
                  {m.role === "owner" ? <Crown className="size-3" /> : m.role === "admin" ? <Shield className="size-3" /> : null}
                  {ROLE_LABEL[m.role]}
                </Badge>
                {(canRemove || canChangeRole) ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Kelola ${m.profile.full_name}`}><MoreHorizontal /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-64">
                      {canChangeRole && (
                        <>
                          <DropdownMenuLabel>Ubah peran</DropdownMenuLabel>
                          {(["admin", "member"] as const).map((r) => (
                            <DropdownMenuItem key={r} disabled={m.role === r} onSelect={() => changeRole(m, r)}>
                              {r === "admin" ? <Shield /> : <UserPlus />}
                              <span className="flex flex-col">
                                <span>{ROLE_LABEL[r]}{m.role === r && " ✓"}</span>
                                <span className="text-xs font-normal text-muted-foreground">{ROLE_DESCRIPTION[r]}</span>
                              </span>
                            </DropdownMenuItem>
                          ))}
                          <DropdownMenuItem onSelect={() => setPending({ kind: "transfer", member: m })}>
                            <Crown /> Jadikan pemilik
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                        </>
                      )}
                      {canRemove && (
                        <DropdownMenuItem destructive onSelect={() => setPending({ kind: "remove", member: m })}>
                          <UserMinus /> Keluarkan dari ruang kerja
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <span className="w-8" aria-hidden />
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {canManage && (
        <section className="rounded-2xl border bg-card shadow-soft">
          <header className="border-b px-5 py-4">
            <h2 className="font-bold">Tautan undangan aktif <span className="text-muted-foreground">· {invites.length}</span></h2>
            <p className="text-[13px] text-muted-foreground">Tautan hanya ditampilkan sekali saat dibuat. Cabut yang sudah tidak dipakai.</p>
          </header>
          {invites.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted-foreground">Belum ada undangan aktif. Buat satu untuk mengajak timmu.</p>
          ) : (
            <ul className="divide-y">
              {invites.map((inv) => (
                <li key={inv.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <span className="grid size-9 place-items-center rounded-xl bg-primary-soft text-primary"><Link2 className="size-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{inv.email ?? "Tautan tim (siapa pun yang punya tautan)"}</p>
                    <p className="text-xs text-muted-foreground">
                      {ROLE_LABEL[inv.role]} · {inv.max_uses ? `${inv.use_count}/${inv.max_uses} terpakai` : `${inv.use_count} bergabung`} · berakhir {formatDateTime(inv.expires_at)}
                    </p>
                  </div>
                  <Button
                    variant="destructive-ghost"
                    size="sm"
                    onClick={async () => {
                      const res = await revokeInviteAction(workspaceId, inv.id);
                      if (!res.ok) toast.error(res.error);
                      else toast.success("Undangan dicabut");
                    }}
                  >
                    <X /> Cabut
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="rounded-2xl border bg-card/60 p-5">
        <h3 className="text-sm font-bold">Sekilas tentang peran</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {(["owner", "admin", "member"] as const).map((r) => (
            <div key={r} className="rounded-xl border bg-card p-3">
              <Badge className={ROLE_BADGE[r]}>{ROLE_LABEL[r]}</Badge>
              <p className="mt-2 text-[13px] text-muted-foreground">{ROLE_DESCRIPTION[r]}</p>
            </div>
          ))}
        </div>
      </section>

      {canManage && <InviteDialog workspaceId={workspaceId} callerRole={role} open={inviteOpen} onOpenChange={setInviteOpen} />}

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(o) => !o && setPending(null)}
        title={pending?.kind === "transfer" ? `Jadikan ${pending.member.profile.full_name} pemilik?` : `Keluarkan ${pending?.member.profile.full_name}?`}
        description={
          pending?.kind === "transfer"
            ? "Dia akan memegang kendali penuh ruang kerja ini. Kamu menjadi admin."
            : "Dia kehilangan akses ke semua proyek di ruang kerja ini. Tugasnya jadi tanpa penanggung jawab."
        }
        confirmLabel={pending?.kind === "transfer" ? "Pindahkan kepemilikan" : "Keluarkan anggota"}
        destructive
        onConfirm={async () => {
          if (!pending) return;
          const res =
            pending.kind === "transfer"
              ? await transferOwnershipAction(workspaceId, pending.member.user_id)
              : await removeMemberAction(workspaceId, pending.member.user_id);
          if (!res.ok) return void toast.error(res.error);
          toast.success(res.message ?? "Selesai");
          setPending(null);
        }}
      />
    </div>
  );
}
