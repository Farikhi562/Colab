-- ═══════════════════════════════════════════════════════════════════════════
-- P05 — Resource & Submission Center
--   • project_resources  : files + external links (project library, task
--                          attachments and deliverable attachments share ONE
--                          table and ONE storage pipeline)
--   • project_deliverables: required competition outputs, review & submission
--   • private Storage bucket `project-files` (25 MB, allow-listed types)
--   • create_project_with_plan(): atomic "project from template" creation
-- Additive only. No existing table or row is modified.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Enums ──────────────────────────────────────────────────────────────────
create type public.resource_kind as enum ('file', 'link');
create type public.resource_category as enum (
  'research', 'documents', 'proposal', 'design', 'prototype', 'presentation', 'submission', 'other'
);
create type public.deliverable_status as enum ('not_started', 'in_progress', 'in_review', 'approved', 'submitted');

-- ─── Shared file rules (single source of truth for the DB side) ────────────
create or replace function public.allowed_file_mime_types()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'image/png', 'image/jpeg',
    'application/zip', 'application/x-zip-compressed'
  ];
$$;

create or replace function public.max_file_bytes()
returns bigint
language sql
immutable
set search_path = ''
as $$ select 26214400::bigint $$;  -- 25 MB

-- Safely read a UUID path segment (1-based) from a storage object name.
create or replace function public.storage_path_uuid(_name text, _index integer)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(_name, '/', _index) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(_name, '/', _index)::uuid
  end;
$$;

-- ─── Storage bucket: private, size + type limited ──────────────────────────
-- Object names: <workspace_id>/<project_id>/<random>/<file name>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-files', 'project-files', false, 26214400, public.allowed_file_mime_types())
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "project-files: members read" on storage.objects
  for select to authenticated
  using (bucket_id = 'project-files' and public.is_workspace_member(public.storage_path_uuid(name, 1)));

create policy "project-files: members upload into their project folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'project-files'
    and public.is_workspace_member(public.storage_path_uuid(name, 1))
    and public.project_workspace_id(public.storage_path_uuid(name, 2)) = public.storage_path_uuid(name, 1)
  );

create policy "project-files: uploader or owner/admin delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'project-files'
    and (
      coalesce(owner_id, owner::text) = (select auth.uid())::text
      or public.has_workspace_role(public.storage_path_uuid(name, 1), array['owner', 'admin']::public.workspace_role[])
    )
  );
-- No UPDATE policy: stored files are immutable (no silent overwrite).

-- ─── project_deliverables ───────────────────────────────────────────────────
create table public.project_deliverables (
  id              uuid primary key default gen_random_uuid(),
  workspace_id    uuid not null references public.workspaces (id) on delete cascade,
  project_id      uuid not null references public.projects (id) on delete cascade,
  title           text not null check (char_length(btrim(title)) between 1 and 160),
  description     text check (description is null or char_length(description) <= 4000),
  assignee_id     uuid references public.profiles (id) on delete set null,
  status          public.deliverable_status not null default 'not_started',
  due_at          timestamptz,
  position        integer not null default 0,
  reviewer_notes  text check (reviewer_notes is null or char_length(reviewer_notes) <= 4000),
  reviewed_by     uuid references public.profiles (id) on delete set null,
  reviewed_at     timestamptz,
  submitted_by    uuid references public.profiles (id) on delete set null,
  submitted_at    timestamptz,
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index project_deliverables_project_idx on public.project_deliverables (project_id, position);
create index project_deliverables_workspace_due_idx on public.project_deliverables (workspace_id, due_at);
create index project_deliverables_assignee_idx on public.project_deliverables (assignee_id) where assignee_id is not null;

create trigger project_deliverables_set_updated_at
  before update on public.project_deliverables
  for each row execute function public.set_updated_at();

-- SECURITY INVOKER on purpose: `current_user` must be the caller's role so
-- client writes can be told apart from trusted server-side writes. All
-- lookups below are permitted by RLS for workspace members.
create or replace function public.deliverables_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  _client boolean := current_user in ('authenticated', 'anon');
  _is_admin boolean;
begin
  if tg_op = 'INSERT' then
    select p.workspace_id into new.workspace_id from public.projects p where p.id = new.project_id;
    if new.workspace_id is null then
      raise exception 'Project not found' using errcode = 'P0002';
    end if;
    if _client then
      new.created_by := auth.uid();
      new.reviewed_by := null; new.reviewed_at := null;
      new.submitted_by := null; new.submitted_at := null;
      new.reviewer_notes := null;
      if new.status in ('approved', 'submitted') then
        new.status := 'not_started';
      end if;
    end if;
  else
    new.workspace_id := old.workspace_id;
    new.project_id := old.project_id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    _is_admin := public.has_workspace_role(new.workspace_id, array['owner', 'admin']::public.workspace_role[]);

    if new.status is distinct from old.status then
      -- Approval and anything touching "submitted" are reviewer decisions.
      if _client and not _is_admin and (new.status in ('approved', 'submitted') or old.status in ('approved', 'submitted')) then
        raise exception 'Only owners and admins can approve, submit or reopen approved/submitted deliverables' using errcode = '42501';
      end if;
      -- Submission is an explicit action via confirm_deliverable_submission().
      if new.status = 'submitted' and _client
         and coalesce(current_setting('app.confirm_submission', true), '') <> new.id::text then
        raise exception 'Use "Confirm submission" to mark a deliverable as submitted' using errcode = '42501';
      end if;
      if new.status = 'approved' then
        new.reviewed_by := coalesce(auth.uid(), new.reviewed_by);
        new.reviewed_at := now();
      end if;
      if new.status = 'submitted' then
        new.submitted_by := auth.uid();
        new.submitted_at := now();
      elsif old.status = 'submitted' then
        new.submitted_by := null;
        new.submitted_at := null;
      end if;
    else
      new.submitted_by := old.submitted_by;
      new.submitted_at := old.submitted_at;
      if new.reviewer_notes is not distinct from old.reviewer_notes then
        new.reviewed_by := old.reviewed_by;
        new.reviewed_at := old.reviewed_at;
      end if;
    end if;

    if new.reviewer_notes is distinct from old.reviewer_notes then
      if _client and not _is_admin then
        raise exception 'Only owners and admins can write reviewer notes' using errcode = '42501';
      end if;
      new.reviewed_by := auth.uid();
      new.reviewed_at := now();
    end if;
  end if;

  if new.assignee_id is not null and not exists (
    select 1 from public.workspace_members m where m.workspace_id = new.workspace_id and m.user_id = new.assignee_id
  ) then
    raise exception 'Assignee must be a member of this workspace' using errcode = '23514';
  end if;
  new.title := btrim(new.title);
  return new;
end;
$$;
create trigger deliverables_guard before insert or update on public.project_deliverables
  for each row execute function public.deliverables_guard();

-- Explicit, authorised submission confirmation (approval ≠ submission).
create or replace function public.confirm_deliverable_submission(_deliverable_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  _ws uuid;
  _count integer;
begin
  select workspace_id into _ws from public.project_deliverables where id = _deliverable_id;
  if _ws is null then
    raise exception 'Deliverable not found' using errcode = 'P0002';
  end if;
  if not public.has_workspace_role(_ws, array['owner', 'admin']::public.workspace_role[]) then
    raise exception 'Only owners and admins can confirm a submission' using errcode = '42501';
  end if;
  perform set_config('app.confirm_submission', _deliverable_id::text, true);
  update public.project_deliverables set status = 'submitted' where id = _deliverable_id;
  get diagnostics _count = row_count;
  perform set_config('app.confirm_submission', '', true);
  if _count = 0 then
    raise exception 'Deliverable not found' using errcode = 'P0002';
  end if;
end;
$$;

-- ─── project_resources (files & links; library / task / deliverable) ───────
create table public.project_resources (
  id              uuid primary key default gen_random_uuid(),
  workspace_id    uuid not null references public.workspaces (id) on delete cascade,
  project_id      uuid not null references public.projects (id) on delete cascade,
  task_id         uuid references public.tasks (id) on delete cascade,
  deliverable_id  uuid references public.project_deliverables (id) on delete cascade,
  kind            public.resource_kind not null,
  category        public.resource_category not null default 'other',
  title           text not null check (char_length(btrim(title)) between 1 and 160),
  description     text check (description is null or char_length(description) <= 1000),
  file_name       text check (file_name is null or char_length(file_name) between 1 and 200),
  storage_path    text unique,
  mime_type       text,
  size_bytes      bigint check (size_bytes is null or size_bytes between 0 and 26214400),
  external_url    text check (external_url is null or char_length(external_url) <= 2048),
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint project_resources_kind_shape check (
    (kind = 'file' and storage_path is not null and file_name is not null and mime_type is not null and size_bytes is not null and external_url is null)
    or (kind = 'link' and external_url is not null and storage_path is null and file_name is null)
  ),
  constraint project_resources_single_parent check (task_id is null or deliverable_id is null),
  constraint project_resources_url_scheme check (external_url is null or external_url ~* '^https?://[^\s/?#]+\.[^\s]*$')
);
create index project_resources_project_idx on public.project_resources (project_id, created_at desc);
create index project_resources_task_idx on public.project_resources (task_id) where task_id is not null;
create index project_resources_deliverable_idx on public.project_resources (deliverable_id) where deliverable_id is not null;
create index project_resources_title_trgm_idx on public.project_resources using gin (title extensions.gin_trgm_ops);

create trigger project_resources_set_updated_at
  before update on public.project_resources
  for each row execute function public.set_updated_at();

-- SECURITY INVOKER on purpose: `current_user` must be the caller's role so
-- client writes can be told apart from trusted server-side writes. All
-- lookups below are permitted by RLS for workspace members.
create or replace function public.resources_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  _client boolean := current_user in ('authenticated', 'anon');
  _obj record;
  _ext text;
begin
  if tg_op = 'UPDATE' then
    new.workspace_id := old.workspace_id; new.project_id := old.project_id;
    new.task_id := old.task_id; new.deliverable_id := old.deliverable_id;
    new.kind := old.kind; new.file_name := old.file_name; new.storage_path := old.storage_path;
    new.mime_type := old.mime_type; new.size_bytes := old.size_bytes; new.external_url := old.external_url;
    new.created_by := old.created_by; new.created_at := old.created_at;
    new.title := btrim(new.title);
    return new;
  end if;

  select p.workspace_id into new.workspace_id from public.projects p where p.id = new.project_id;
  if new.workspace_id is null then
    raise exception 'Project not found' using errcode = 'P0002';
  end if;
  if _client then
    new.created_by := auth.uid();
  end if;
  if new.task_id is not null and not exists (select 1 from public.tasks t where t.id = new.task_id and t.project_id = new.project_id) then
    raise exception 'Task does not belong to this project' using errcode = '23514';
  end if;
  if new.deliverable_id is not null and not exists (
    select 1 from public.project_deliverables d where d.id = new.deliverable_id and d.project_id = new.project_id
  ) then
    raise exception 'Deliverable does not belong to this project' using errcode = '23514';
  end if;

  if new.kind = 'file' then
    -- The uploaded object must exist, sit in this project's folder and belong
    -- to the caller. Size and type are read from Storage, not from the client.
    if new.storage_path is null or new.storage_path not like (new.workspace_id || '/' || new.project_id || '/%') then
      raise exception 'Invalid storage path for this project' using errcode = '23514';
    end if;
    select o.metadata, coalesce(o.owner_id, o.owner::text) as owner_id into _obj
    from storage.objects o where o.bucket_id = 'project-files' and o.name = new.storage_path;
    if not found then
      raise exception 'Uploaded file not found. Please upload again.' using errcode = 'P0002';
    end if;
    if _client and _obj.owner_id is distinct from auth.uid()::text then
      raise exception 'You can only register files you uploaded' using errcode = '42501';
    end if;
    new.size_bytes := coalesce((_obj.metadata ->> 'size')::bigint, new.size_bytes);
    new.mime_type := coalesce(nullif(_obj.metadata ->> 'mimetype', ''), new.mime_type);
    if new.size_bytes > public.max_file_bytes() then
      raise exception 'Files must be 25 MB or smaller' using errcode = '23514';
    end if;
    if not (new.mime_type = any (public.allowed_file_mime_types())) then
      raise exception 'This file type is not allowed' using errcode = '23514';
    end if;
    _ext := lower(substring(new.file_name from '\.([A-Za-z0-9]+)$'));
    if _ext is null or _ext not in ('pdf', 'docx', 'xlsx', 'pptx', 'png', 'jpg', 'jpeg', 'zip') then
      raise exception 'This file type is not allowed' using errcode = '23514';
    end if;
  end if;
  new.title := btrim(new.title);
  return new;
end;
$$;
create trigger resources_guard before insert or update on public.project_resources
  for each row execute function public.resources_guard();

-- ─── Activity (reuses activity_log) ────────────────────────────────────────
create or replace function public.deliverables_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_activity(new.workspace_id, new.project_id, 'deliverable.created', 'deliverable', new.id,
      jsonb_build_object('title', new.title));
  elsif new.status is distinct from old.status then
    perform public.log_activity(new.workspace_id, new.project_id,
      case when new.status = 'submitted' then 'deliverable.submitted' else 'deliverable.status_changed' end,
      'deliverable', new.id, jsonb_build_object('title', new.title, 'from', old.status, 'to', new.status));
  end if;
  return new;
end;
$$;
create trigger deliverables_activity after insert or update on public.project_deliverables
  for each row execute function public.deliverables_activity();

create or replace function public.resources_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.log_activity(new.workspace_id, new.project_id,
    case when new.kind = 'link' then 'resource.link_added' else 'resource.uploaded' end,
    case when new.task_id is not null then 'task' when new.deliverable_id is not null then 'deliverable' else 'resource' end,
    coalesce(new.task_id, new.deliverable_id, new.id),
    jsonb_build_object('title', new.title, 'task_id', new.task_id, 'deliverable_id', new.deliverable_id));
  return new;
end;
$$;
create trigger resources_activity after insert on public.project_resources
  for each row execute function public.resources_activity();

-- ─── Project from template (atomic; SECURITY INVOKER so RLS applies) ───────
create or replace function public.create_project_with_plan(
  _workspace_id uuid, _project jsonb, _milestones jsonb default '[]', _deliverables jsonb default '[]', _tasks jsonb default '[]'
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  _id uuid;
  _item jsonb;
  _i integer := 0;
begin
  if jsonb_array_length(coalesce(_milestones, '[]')) > 30 or jsonb_array_length(coalesce(_deliverables, '[]')) > 40
     or jsonb_array_length(coalesce(_tasks, '[]')) > 80 then
    raise exception 'Template is too large' using errcode = '22023';
  end if;

  insert into public.projects (workspace_id, name, competition_name, category, organizer, description, icon, color,
                               registration_deadline, submission_deadline, status)
  values (_workspace_id, _project ->> 'name', nullif(_project ->> 'competition_name', ''), nullif(_project ->> 'category', ''),
          nullif(_project ->> 'organizer', ''), nullif(_project ->> 'description', ''), coalesce(_project ->> 'icon', '🏆'),
          coalesce(_project ->> 'color', 'violet'), nullif(_project ->> 'registration_deadline', '')::timestamptz,
          nullif(_project ->> 'submission_deadline', '')::timestamptz, coalesce(_project ->> 'status', 'planning')::public.project_status)
  returning id into _id;

  for _item in select * from jsonb_array_elements(coalesce(_milestones, '[]')) loop
    _i := _i + 1;
    insert into public.project_milestones (project_id, title, description, due_date, position)
    values (_id, _item ->> 'title', nullif(_item ->> 'description', ''), nullif(_item ->> 'due_date', '')::date, _i);
  end loop;

  _i := 0;
  for _item in select * from jsonb_array_elements(coalesce(_deliverables, '[]')) loop
    _i := _i + 1;
    insert into public.project_deliverables (project_id, title, description, due_at, position)
    values (_id, _item ->> 'title', nullif(_item ->> 'description', ''), nullif(_item ->> 'due_at', '')::timestamptz, _i);
  end loop;

  _i := 0;
  for _item in select * from jsonb_array_elements(coalesce(_tasks, '[]')) loop
    _i := _i + 1;
    insert into public.tasks (project_id, title, description, priority, due_date, position)
    values (_id, _item ->> 'title', nullif(_item ->> 'description', ''),
            coalesce(nullif(_item ->> 'priority', ''), 'medium')::public.task_priority,
            nullif(_item ->> 'due_date', '')::date, _i * 1024);
  end loop;

  return _id;
end;
$$;

-- ─── RLS & privileges ───────────────────────────────────────────────────────
alter table public.project_deliverables enable row level security;
alter table public.project_resources enable row level security;

revoke all on public.project_deliverables, public.project_resources from anon, authenticated;
grant select, delete on public.project_deliverables, public.project_resources to authenticated;
grant insert (project_id, title, description, assignee_id, status, due_at, position) on public.project_deliverables to authenticated;
grant update (title, description, assignee_id, status, due_at, position, reviewer_notes) on public.project_deliverables to authenticated;
grant insert (project_id, task_id, deliverable_id, kind, category, title, description, file_name, storage_path, mime_type, size_bytes, external_url)
  on public.project_resources to authenticated;
grant update (title, description, category) on public.project_resources to authenticated;

create policy "deliverables: members read" on public.project_deliverables
  for select to authenticated using (public.is_workspace_member(workspace_id));
create policy "deliverables: members create" on public.project_deliverables
  for insert to authenticated with check (public.is_workspace_member(public.project_workspace_id(project_id)));
create policy "deliverables: admins, creator or assignee update" on public.project_deliverables
  for update to authenticated
  using (
    public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[])
    or (public.is_workspace_member(workspace_id) and (created_by = (select auth.uid()) or assignee_id = (select auth.uid())))
  )
  with check (public.is_workspace_member(workspace_id));
create policy "deliverables: admins or creator delete" on public.project_deliverables
  for delete to authenticated
  using (
    public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[])
    or (public.is_workspace_member(workspace_id) and created_by = (select auth.uid()))
  );

create policy "resources: members read" on public.project_resources
  for select to authenticated using (public.is_workspace_member(workspace_id));
create policy "resources: members add" on public.project_resources
  for insert to authenticated with check (public.is_workspace_member(public.project_workspace_id(project_id)));
create policy "resources: uploader or owner/admin edit" on public.project_resources
  for update to authenticated
  using (
    public.is_workspace_member(workspace_id)
    and (created_by = (select auth.uid()) or public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[]))
  )
  with check (public.is_workspace_member(workspace_id));
create policy "resources: uploader or owner/admin delete" on public.project_resources
  for delete to authenticated
  using (
    public.is_workspace_member(workspace_id)
    and (created_by = (select auth.uid()) or public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[]))
  );

revoke execute on function public.confirm_deliverable_submission(uuid) from public, anon;
revoke execute on function public.create_project_with_plan(uuid, jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.confirm_deliverable_submission(uuid) to authenticated;
grant execute on function public.create_project_with_plan(uuid, jsonb, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.storage_path_uuid(text, integer) to authenticated;
grant execute on function public.allowed_file_mime_types() to authenticated;
grant execute on function public.max_file_bytes() to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.project_deliverables;
  end if;
end;
$$;
