-- ═══════════════════════════════════════════════════════════════════════════
-- Authorization helpers, integrity triggers, activity log, and RPCs
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Authorization helpers (SECURITY DEFINER avoids RLS recursion) ─────────
create or replace function public.is_workspace_member(_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = _workspace_id and m.user_id = auth.uid()
  );
$$;

create or replace function public.has_workspace_role(_workspace_id uuid, _roles public.workspace_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = _workspace_id and m.user_id = auth.uid() and m.role = any (_roles)
  );
$$;

create or replace function public.project_workspace_id(_project_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.workspace_id from public.projects p where p.id = _project_id;
$$;

create or replace function public.task_workspace_id(_task_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.workspace_id from public.tasks t where t.id = _task_id;
$$;

create or replace function public.shares_workspace_with(_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members mine
    join public.workspace_members theirs on theirs.workspace_id = mine.workspace_id
    where mine.user_id = auth.uid() and theirs.user_id = _user_id
  );
$$;

create or replace function public.hash_invite_token(_token text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(extensions.digest(convert_to(_token, 'UTF8'), 'sha256'), 'hex');
$$;

-- ─── Integrity triggers ─────────────────────────────────────────────────────

-- profiles: email is managed by auth sync only.
create or replace function public.profiles_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null and new.email is distinct from old.email then
    new.email := old.email;
  end if;
  new.full_name := btrim(new.full_name);
  return new;
end;
$$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

-- projects: creator is the caller, workspace is immutable.
create or replace function public.projects_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.created_by := auth.uid();
    end if;
  else
    new.workspace_id := old.workspace_id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  new.name := btrim(new.name);
  return new;
end;
$$;
create trigger projects_guard before insert or update on public.projects
  for each row execute function public.projects_guard();

-- milestones: creator is the caller, project is immutable.
create or replace function public.milestones_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.created_by := auth.uid();
    end if;
  else
    new.project_id := old.project_id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  new.title := btrim(new.title);
  return new;
end;
$$;
create trigger milestones_guard before insert or update on public.project_milestones
  for each row execute function public.milestones_guard();

-- tasks: derive workspace, validate assignee membership, maintain completed_at.
create or replace function public.tasks_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  _workspace_id uuid;
begin
  if tg_op = 'INSERT' then
    select p.workspace_id into _workspace_id from public.projects p where p.id = new.project_id;
    if _workspace_id is null then
      raise exception 'Project not found' using errcode = 'P0002';
    end if;
    new.workspace_id := _workspace_id;
    if auth.uid() is not null then
      new.created_by := auth.uid();
    end if;
  else
    -- Tasks cannot be moved to another project; ownership fields are immutable.
    new.project_id := old.project_id;
    new.workspace_id := old.workspace_id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;

  if new.assignee_id is not null and not exists (
    select 1 from public.workspace_members m
    where m.workspace_id = new.workspace_id and m.user_id = new.assignee_id
  ) then
    raise exception 'Assignee must be a member of this workspace' using errcode = '23514';
  end if;

  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done') then
    new.completed_at := now();
  elsif new.status <> 'done' then
    new.completed_at := null;
  end if;

  new.title := btrim(new.title);
  return new;
end;
$$;
create trigger tasks_guard before insert or update on public.tasks
  for each row execute function public.tasks_guard();

-- comments: author is the caller, task is immutable.
create or replace function public.task_comments_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.author_id := auth.uid();
    end if;
  else
    new.task_id := old.task_id;
    new.author_id := old.author_id;
    new.created_at := old.created_at;
  end if;
  new.body := btrim(new.body);
  return new;
end;
$$;
create trigger task_comments_guard before insert or update on public.task_comments
  for each row execute function public.task_comments_guard();

-- When someone leaves / is removed, unassign their tasks in that workspace.
create or replace function public.workspace_members_after_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.tasks set assignee_id = null
  where workspace_id = old.workspace_id and assignee_id = old.user_id;
  return old;
end;
$$;
create trigger workspace_members_after_delete after delete on public.workspace_members
  for each row execute function public.workspace_members_after_delete();

-- ─── Activity log triggers ──────────────────────────────────────────────────
create or replace function public.log_activity(
  _workspace_id uuid, _project_id uuid, _action text, _entity_type text, _entity_id uuid, _metadata jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.activity_log (workspace_id, project_id, actor_id, action, entity_type, entity_id, metadata)
  values (_workspace_id, _project_id, auth.uid(), _action, _entity_type, _entity_id, coalesce(_metadata, '{}'::jsonb));
$$;
revoke all on function public.log_activity(uuid, uuid, text, text, uuid, jsonb) from public, anon, authenticated;

create or replace function public.projects_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_activity(new.workspace_id, new.id, 'project.created', 'project', new.id,
      jsonb_build_object('name', new.name));
  elsif new.status is distinct from old.status then
    perform public.log_activity(new.workspace_id, new.id, 'project.status_changed', 'project', new.id,
      jsonb_build_object('name', new.name, 'from', old.status, 'to', new.status));
  end if;
  return new;
end;
$$;
create trigger projects_activity after insert or update on public.projects
  for each row execute function public.projects_activity();

create or replace function public.tasks_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  _assignee_name text;
begin
  if tg_op = 'INSERT' then
    perform public.log_activity(new.workspace_id, new.project_id, 'task.created', 'task', new.id,
      jsonb_build_object('title', new.title));
  elsif tg_op = 'DELETE' then
    -- Skip when the whole project is being deleted (cascade).
    if exists (select 1 from public.projects p where p.id = old.project_id) then
      perform public.log_activity(old.workspace_id, old.project_id, 'task.deleted', 'task', null,
        jsonb_build_object('title', old.title));
    end if;
    return old;
  else
    if new.status is distinct from old.status then
      perform public.log_activity(new.workspace_id, new.project_id, 'task.status_changed', 'task', new.id,
        jsonb_build_object('title', new.title, 'from', old.status, 'to', new.status));
    end if;
    if new.assignee_id is distinct from old.assignee_id and new.assignee_id is not null then
      select full_name into _assignee_name from public.profiles where id = new.assignee_id;
      perform public.log_activity(new.workspace_id, new.project_id, 'task.assigned', 'task', new.id,
        jsonb_build_object('title', new.title, 'assignee_id', new.assignee_id, 'assignee_name', _assignee_name));
    end if;
  end if;
  return new;
end;
$$;
create trigger tasks_activity after insert or update or delete on public.tasks
  for each row execute function public.tasks_activity();

create or replace function public.task_comments_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  _task record;
begin
  select t.workspace_id, t.project_id, t.title into _task from public.tasks t where t.id = new.task_id;
  perform public.log_activity(_task.workspace_id, _task.project_id, 'comment.added', 'task', new.task_id,
    jsonb_build_object('title', _task.title, 'excerpt', left(new.body, 120)));
  return new;
end;
$$;
create trigger task_comments_activity after insert on public.task_comments
  for each row execute function public.task_comments_activity();

create or replace function public.milestones_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  _workspace_id uuid;
begin
  select p.workspace_id into _workspace_id from public.projects p where p.id = new.project_id;
  if tg_op = 'INSERT' then
    perform public.log_activity(_workspace_id, new.project_id, 'milestone.created', 'milestone', new.id,
      jsonb_build_object('title', new.title));
  elsif new.status = 'completed' and old.status is distinct from 'completed' then
    perform public.log_activity(_workspace_id, new.project_id, 'milestone.completed', 'milestone', new.id,
      jsonb_build_object('title', new.title));
  end if;
  return new;
end;
$$;
create trigger milestones_activity after insert or update on public.project_milestones
  for each row execute function public.milestones_activity();

create or replace function public.members_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  _name text;
begin
  select full_name into _name from public.profiles where id = new.user_id;
  if new.role <> 'owner' then
    insert into public.activity_log (workspace_id, actor_id, action, entity_type, entity_id, metadata)
    values (new.workspace_id, new.user_id, 'member.joined', 'member', new.user_id,
            jsonb_build_object('name', _name, 'role', new.role));
  end if;
  return new;
end;
$$;
create trigger members_activity after insert on public.workspace_members
  for each row execute function public.members_activity();

-- ═══════════════════════════════════════════════════════════════════════════
-- RPCs — privileged operations with explicit server-side checks
-- ═══════════════════════════════════════════════════════════════════════════

-- Create a workspace and make the caller its owner (atomic).
create or replace function public.create_workspace(
  _name text, _icon text default '🚀', _color text default 'violet', _description text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  _uid uuid := auth.uid();
  _id uuid;
begin
  if _uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  if (select count(*) from public.workspace_members where user_id = _uid and role = 'owner') >= 20 then
    raise exception 'You can own at most 20 workspaces' using errcode = 'P0001';
  end if;

  insert into public.workspaces (name, icon, color, description, created_by)
  values (btrim(_name), coalesce(nullif(btrim(_icon), ''), '🚀'), coalesce(_color, 'violet'),
          nullif(btrim(coalesce(_description, '')), ''), _uid)
  returning id into _id;

  insert into public.workspace_members (workspace_id, user_id, role) values (_id, _uid, 'owner');
  return _id;
end;
$$;

-- Create an invite. Returns the raw token ONCE; only its hash is stored.
create or replace function public.create_workspace_invite(
  _workspace_id uuid,
  _role public.workspace_role default 'member',
  _email text default null,
  _expires_in_hours integer default 168
)
returns table (invite_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  _uid uuid := auth.uid();
  _caller_role public.workspace_role;
  _token text;
  _email_norm text := nullif(lower(btrim(coalesce(_email, ''))), '');
  _expires timestamptz;
  _id uuid;
begin
  if _uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  select role into _caller_role from public.workspace_members where workspace_id = _workspace_id and user_id = _uid;
  if _caller_role is null or _caller_role not in ('owner', 'admin') then
    raise exception 'Only owners and admins can invite members' using errcode = '42501';
  end if;
  if _role not in ('admin', 'member') then
    raise exception 'Invalid role for invite' using errcode = '22023';
  end if;
  if _role = 'admin' and _caller_role <> 'owner' then
    raise exception 'Only the owner can invite admins' using errcode = '42501';
  end if;
  if _expires_in_hours is null or _expires_in_hours < 1 or _expires_in_hours > 720 then
    raise exception 'Expiry must be between 1 hour and 30 days' using errcode = '22023';
  end if;
  if _email_norm is not null and exists (
    select 1 from public.workspace_members m join public.profiles p on p.id = m.user_id
    where m.workspace_id = _workspace_id and lower(p.email) = _email_norm
  ) then
    raise exception 'This person is already a member of the workspace' using errcode = '23505';
  end if;
  if (select count(*) from public.workspace_invites i
      where i.workspace_id = _workspace_id and i.revoked_at is null and i.expires_at > now()) >= 50 then
    raise exception 'Too many active invites. Revoke some first.' using errcode = 'P0001';
  end if;

  _token := encode(extensions.gen_random_bytes(24), 'hex');
  _expires := now() + make_interval(hours => _expires_in_hours);

  insert into public.workspace_invites (workspace_id, token_hash, email, role, max_uses, expires_at, created_by)
  values (_workspace_id, public.hash_invite_token(_token), _email_norm, _role,
          case when _email_norm is null then null else 1 end, _expires, _uid)
  returning id into _id;

  return query select _id, _token, _expires;
end;
$$;

-- Public preview of an invite (only reveals minimal info to token holders).
create or replace function public.get_invite_preview(_token text)
returns table (
  workspace_id uuid,
  workspace_name text,
  workspace_icon text,
  workspace_color text,
  role public.workspace_role,
  inviter_name text,
  expires_at timestamptz,
  member_count integer,
  email_restricted boolean,
  status text,
  already_member boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  _inv public.workspace_invites;
  _status text;
begin
  if _token is null or char_length(_token) <> 48 then
    return query select null::uuid, null::text, null::text, null::text, null::public.workspace_role, null::text,
      null::timestamptz, null::integer, null::boolean, 'invalid'::text, false;
    return;
  end if;

  select * into _inv from public.workspace_invites i where i.token_hash = public.hash_invite_token(_token);
  if not found then
    return query select null::uuid, null::text, null::text, null::text, null::public.workspace_role, null::text,
      null::timestamptz, null::integer, null::boolean, 'invalid'::text, false;
    return;
  end if;

  _status := case
    when _inv.revoked_at is not null then 'revoked'
    when _inv.expires_at <= now() then 'expired'
    when _inv.max_uses is not null and _inv.use_count >= _inv.max_uses then 'used'
    else 'valid'
  end;

  return query
  select w.id, w.name, w.icon, w.color, _inv.role, p.full_name, _inv.expires_at,
         (select count(*)::integer from public.workspace_members m where m.workspace_id = w.id),
         _inv.email is not null,
         _status,
         coalesce(public.is_workspace_member(w.id), false)
  from public.workspaces w
  left join public.profiles p on p.id = _inv.created_by
  where w.id = _inv.workspace_id;
end;
$$;

-- Accept an invite: validates token, expiry, revocation, usage, email, duplicates.
create or replace function public.accept_workspace_invite(_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  _uid uuid := auth.uid();
  _inv public.workspace_invites;
  _email text;
begin
  if _uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  if _token is null or char_length(_token) <> 48 then
    raise exception 'Invite link is invalid' using errcode = 'P0002';
  end if;

  select * into _inv from public.workspace_invites i
  where i.token_hash = public.hash_invite_token(_token)
  for update;

  if not found then
    raise exception 'Invite link is invalid' using errcode = 'P0002';
  end if;
  if _inv.revoked_at is not null then
    raise exception 'This invite has been revoked' using errcode = 'P0001';
  end if;
  if _inv.expires_at <= now() then
    raise exception 'This invite has expired' using errcode = 'P0001';
  end if;
  if _inv.max_uses is not null and _inv.use_count >= _inv.max_uses then
    raise exception 'This invite has already been used' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.workspace_members m where m.workspace_id = _inv.workspace_id and m.user_id = _uid) then
    raise exception 'You are already a member of this workspace' using errcode = '23505';
  end if;
  if _inv.email is not null then
    select lower(u.email) into _email from auth.users u where u.id = _uid;
    if _email is distinct from _inv.email then
      raise exception 'This invite was sent to a different email address' using errcode = '42501';
    end if;
  end if;

  insert into public.workspace_members (workspace_id, user_id, role) values (_inv.workspace_id, _uid, _inv.role);
  update public.workspace_invites set use_count = use_count + 1 where id = _inv.id;
  return _inv.workspace_id;
end;
$$;

create or replace function public.revoke_workspace_invite(_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  _ws uuid;
begin
  select workspace_id into _ws from public.workspace_invites where id = _invite_id;
  if _ws is null or not public.has_workspace_role(_ws, array['owner', 'admin']::public.workspace_role[]) then
    raise exception 'Invite not found or not allowed' using errcode = '42501';
  end if;
  update public.workspace_invites set revoked_at = coalesce(revoked_at, now()) where id = _invite_id;
end;
$$;

-- Change a member role. Owner only; owner role itself cannot be assigned here.
create or replace function public.update_member_role(_workspace_id uuid, _user_id uuid, _role public.workspace_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  _target_role public.workspace_role;
begin
  if not public.has_workspace_role(_workspace_id, array['owner']::public.workspace_role[]) then
    raise exception 'Only the workspace owner can change roles' using errcode = '42501';
  end if;
  if _role not in ('admin', 'member') then
    raise exception 'Use ownership transfer to change the owner' using errcode = '22023';
  end if;
  select role into _target_role from public.workspace_members where workspace_id = _workspace_id and user_id = _user_id;
  if _target_role is null then
    raise exception 'Member not found' using errcode = 'P0002';
  end if;
  if _target_role = 'owner' then
    raise exception 'The owner role cannot be changed here' using errcode = '42501';
  end if;
  update public.workspace_members set role = _role where workspace_id = _workspace_id and user_id = _user_id;
end;
$$;

-- Transfer ownership to another member (owner becomes admin).
create or replace function public.transfer_workspace_ownership(_workspace_id uuid, _new_owner_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  _uid uuid := auth.uid();
begin
  if not public.has_workspace_role(_workspace_id, array['owner']::public.workspace_role[]) then
    raise exception 'Only the workspace owner can transfer ownership' using errcode = '42501';
  end if;
  if _new_owner_id = _uid then
    raise exception 'You already own this workspace' using errcode = '22023';
  end if;
  if not exists (select 1 from public.workspace_members where workspace_id = _workspace_id and user_id = _new_owner_id) then
    raise exception 'Member not found' using errcode = 'P0002';
  end if;
  update public.workspace_members set role = 'admin' where workspace_id = _workspace_id and user_id = _uid;
  update public.workspace_members set role = 'owner' where workspace_id = _workspace_id and user_id = _new_owner_id;
end;
$$;

-- Remove a member, or leave the workspace (when _user_id = caller).
create or replace function public.remove_workspace_member(_workspace_id uuid, _user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  _uid uuid := auth.uid();
  _caller_role public.workspace_role;
  _target_role public.workspace_role;
begin
  if _uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  select role into _caller_role from public.workspace_members where workspace_id = _workspace_id and user_id = _uid;
  select role into _target_role from public.workspace_members where workspace_id = _workspace_id and user_id = _user_id;
  if _caller_role is null or _target_role is null then
    raise exception 'Member not found' using errcode = 'P0002';
  end if;
  if _target_role = 'owner' then
    raise exception 'The owner cannot be removed. Transfer ownership first.' using errcode = '42501';
  end if;
  if _user_id <> _uid then
    if _caller_role = 'member' then
      raise exception 'You do not have permission to remove members' using errcode = '42501';
    end if;
    if _caller_role = 'admin' and _target_role <> 'member' then
      raise exception 'Admins can only remove members' using errcode = '42501';
    end if;
  end if;
  delete from public.workspace_members where workspace_id = _workspace_id and user_id = _user_id;
end;
$$;
