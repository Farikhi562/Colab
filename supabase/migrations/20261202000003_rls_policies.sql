-- ═══════════════════════════════════════════════════════════════════════════
-- Row Level Security, privileges, realtime, storage
-- ═══════════════════════════════════════════════════════════════════════════

alter table public.profiles            enable row level security;
alter table public.workspaces          enable row level security;
alter table public.workspace_members   enable row level security;
alter table public.workspace_invites   enable row level security;
alter table public.projects            enable row level security;
alter table public.project_milestones  enable row level security;
alter table public.tasks               enable row level security;
alter table public.task_comments       enable row level security;
alter table public.activity_log        enable row level security;

-- ─── Table privileges (defence in depth on top of RLS) ─────────────────────
-- Anonymous visitors never touch tables directly.
revoke all on all tables in schema public from anon;

revoke all on public.profiles, public.workspaces, public.workspace_members, public.workspace_invites,
              public.activity_log from authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;

grant select on public.workspaces to authenticated;
grant update (name, description, icon, color) on public.workspaces to authenticated;
grant delete on public.workspaces to authenticated;

grant select on public.workspace_members to authenticated;

-- token_hash is intentionally NOT readable by clients.
grant select (id, workspace_id, email, role, max_uses, use_count, expires_at, revoked_at, created_by, created_at, updated_at)
  on public.workspace_invites to authenticated;

grant select on public.activity_log to authenticated;

grant select, insert, update, delete on public.projects, public.project_milestones, public.tasks, public.task_comments
  to authenticated;

-- ─── Function privileges ────────────────────────────────────────────────────
revoke execute on all functions in schema public from public, anon;

grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.has_workspace_role(uuid, public.workspace_role[]) to authenticated;
grant execute on function public.project_workspace_id(uuid) to authenticated;
grant execute on function public.task_workspace_id(uuid) to authenticated;
grant execute on function public.shares_workspace_with(uuid) to authenticated;
grant execute on function public.create_workspace(text, text, text, text) to authenticated;
grant execute on function public.create_workspace_invite(uuid, public.workspace_role, text, integer) to authenticated;
grant execute on function public.get_invite_preview(text) to anon, authenticated;
grant execute on function public.accept_workspace_invite(text) to authenticated;
grant execute on function public.revoke_workspace_invite(uuid) to authenticated;
grant execute on function public.update_member_role(uuid, uuid, public.workspace_role) to authenticated;
grant execute on function public.transfer_workspace_ownership(uuid, uuid) to authenticated;
grant execute on function public.remove_workspace_member(uuid, uuid) to authenticated;

-- ─── profiles ───────────────────────────────────────────────────────────────
create policy "profiles: read self and teammates" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.shares_workspace_with(id));

create policy "profiles: update self" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ─── workspaces ─────────────────────────────────────────────────────────────
create policy "workspaces: members can read" on public.workspaces
  for select to authenticated
  using (public.is_workspace_member(id));

create policy "workspaces: owner can update" on public.workspaces
  for update to authenticated
  using (public.has_workspace_role(id, array['owner']::public.workspace_role[]))
  with check (public.has_workspace_role(id, array['owner']::public.workspace_role[]));

create policy "workspaces: owner can delete" on public.workspaces
  for delete to authenticated
  using (public.has_workspace_role(id, array['owner']::public.workspace_role[]));
-- INSERT happens only through public.create_workspace().

-- ─── workspace_members ──────────────────────────────────────────────────────
create policy "members: members can read roster" on public.workspace_members
  for select to authenticated
  using (public.is_workspace_member(workspace_id));
-- Writes happen only through RPCs (accept/remove/update role/transfer).

-- ─── workspace_invites ──────────────────────────────────────────────────────
create policy "invites: owners and admins can read" on public.workspace_invites
  for select to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[]));
-- Writes happen only through RPCs.

-- ─── projects ───────────────────────────────────────────────────────────────
create policy "projects: members can read" on public.projects
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "projects: owners/admins can create" on public.projects
  for insert to authenticated
  with check (public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[]));

create policy "projects: owners/admins can update" on public.projects
  for update to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[]))
  with check (public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[]));

create policy "projects: owners/admins can delete" on public.projects
  for delete to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[]));

-- ─── project_milestones ─────────────────────────────────────────────────────
create policy "milestones: members can read" on public.project_milestones
  for select to authenticated
  using (public.is_workspace_member(public.project_workspace_id(project_id)));

create policy "milestones: owners/admins can create" on public.project_milestones
  for insert to authenticated
  with check (public.has_workspace_role(public.project_workspace_id(project_id), array['owner', 'admin']::public.workspace_role[]));

create policy "milestones: owners/admins can update" on public.project_milestones
  for update to authenticated
  using (public.has_workspace_role(public.project_workspace_id(project_id), array['owner', 'admin']::public.workspace_role[]))
  with check (public.has_workspace_role(public.project_workspace_id(project_id), array['owner', 'admin']::public.workspace_role[]));

create policy "milestones: owners/admins can delete" on public.project_milestones
  for delete to authenticated
  using (public.has_workspace_role(public.project_workspace_id(project_id), array['owner', 'admin']::public.workspace_role[]));

-- ─── tasks ──────────────────────────────────────────────────────────────────
create policy "tasks: members can read" on public.tasks
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "tasks: members can create" on public.tasks
  for insert to authenticated
  with check (public.is_workspace_member(public.project_workspace_id(project_id)));

-- Owners/admins can update any task; members can update tasks they created or are assigned to.
create policy "tasks: permitted members can update" on public.tasks
  for update to authenticated
  using (
    public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[])
    or (public.is_workspace_member(workspace_id)
        and (created_by = (select auth.uid()) or assignee_id = (select auth.uid())))
  )
  with check (public.is_workspace_member(workspace_id));

create policy "tasks: owners/admins or creator can delete" on public.tasks
  for delete to authenticated
  using (
    public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[])
    or (public.is_workspace_member(workspace_id) and created_by = (select auth.uid()))
  );

-- ─── task_comments ──────────────────────────────────────────────────────────
create policy "comments: members can read" on public.task_comments
  for select to authenticated
  using (public.is_workspace_member(public.task_workspace_id(task_id)));

create policy "comments: members can write" on public.task_comments
  for insert to authenticated
  with check (public.is_workspace_member(public.task_workspace_id(task_id)));

create policy "comments: authors can edit" on public.task_comments
  for update to authenticated
  using (author_id = (select auth.uid()) and public.is_workspace_member(public.task_workspace_id(task_id)))
  with check (author_id = (select auth.uid()));

create policy "comments: authors or admins can delete" on public.task_comments
  for delete to authenticated
  using (
    (author_id = (select auth.uid()) and public.is_workspace_member(public.task_workspace_id(task_id)))
    or public.has_workspace_role(public.task_workspace_id(task_id), array['owner', 'admin']::public.workspace_role[])
  );

-- ─── activity_log ───────────────────────────────────────────────────────────
create policy "activity: members can read" on public.activity_log
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

-- ─── Realtime ───────────────────────────────────────────────────────────────
-- Realtime respects RLS, so clients only receive rows they can read.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.tasks, public.task_comments, public.project_milestones;
  end if;
end;
$$;

-- ─── Storage: avatars bucket ────────────────────────────────────────────────
-- Files live at avatars/<user_id>/<file>. Public read, owner-only write.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

create policy "avatars: users upload to own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: users update own files" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: users delete own files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
