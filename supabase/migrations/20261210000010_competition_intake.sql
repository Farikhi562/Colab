-- AI Competition Intake: confirmed competition details, WEBP flyers, a private
-- staging folder for analysis files, and idempotent project creation.
-- Additive only; no existing data is changed.

alter table public.projects
  add column competition_info text check (competition_info is null or char_length(competition_info) <= 8000),
  add column intake_key uuid;
create unique index projects_intake_key on public.projects (workspace_id, intake_key) where intake_key is not null;

-- ─── WEBP in the Resource Hub ──────────────────────────────────────────────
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
    'image/png', 'image/webp', 'image/jpeg',
    'application/zip', 'application/x-zip-compressed'
  ];
$$;

update storage.buckets set allowed_mime_types = public.allowed_file_mime_types() where id = 'project-files';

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
    if _ext is null or _ext not in ('pdf', 'docx', 'xlsx', 'pptx', 'png', 'webp', 'jpg', 'jpeg', 'zip') then
      raise exception 'This file type is not allowed' using errcode = '23514';
    end if;
  end if;
  new.title := btrim(new.title);
  return new;
end;
$$;

-- ─── Staging files: <workspace_id>/intake/<user_id>/<random>/<file name> ───
create policy "project-files: admins stage intake files" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'project-files'
    and split_part(name, '/', 2) = 'intake'
    and public.storage_path_uuid(name, 3) = (select auth.uid())
    and public.has_workspace_role(public.storage_path_uuid(name, 1), array['owner', 'admin']::public.workspace_role[])
  );
-- Staged files are visible only to the person who uploaded them.
create policy "project-files: intake files are private" on storage.objects
  as restrictive for select to authenticated
  using (bucket_id <> 'project-files' or split_part(name, '/', 2) <> 'intake' or public.storage_path_uuid(name, 3) = (select auth.uid()));

-- ─── Create once per intake (SECURITY INVOKER so RLS and plan limits apply) ─
create or replace function public.create_project_from_intake(
  _workspace_id uuid, _intake_key uuid, _project jsonb, _info text,
  _milestones jsonb default '[]', _deliverables jsonb default '[]', _tasks jsonb default '[]'
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  _id uuid;
begin
  if _intake_key is null then
    raise exception 'Permintaan tidak valid' using errcode = '22023';
  end if;
  -- Serialises double clicks and retries of the same draft.
  perform pg_advisory_xact_lock(hashtextextended(_workspace_id::text || _intake_key::text, 10));
  select p.id into _id from public.projects p where p.workspace_id = _workspace_id and p.intake_key = _intake_key;
  if _id is not null then
    return _id;
  end if;
  _id := public.create_project_with_plan(_workspace_id, _project, _milestones, _deliverables, _tasks);
  update public.projects set competition_info = nullif(btrim(_info), ''), intake_key = _intake_key where id = _id;
  return _id;
end;
$$;
revoke execute on function public.create_project_from_intake(uuid, uuid, jsonb, text, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.create_project_from_intake(uuid, uuid, jsonb, text, jsonb, jsonb, jsonb) to authenticated;
