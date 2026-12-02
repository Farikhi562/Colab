-- Plan entitlements and server-side limits. Additive: existing rows are never
-- changed or removed; workspaces already over a limit just cannot add more.

-- Lifetime plan for one account, applied to the workspaces that account OWNS.
-- Rows are added only by a database administrator (supabase/grant-lifetime.sql).
create table public.account_entitlements (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  plan text not null check (plan in ('rakit', 'orbit')),
  created_at timestamptz not null default now()
);
alter table public.account_entitlements enable row level security;
revoke all on public.account_entitlements from anon, authenticated;

create or replace function public.workspace_plan_id(_workspace_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select e.plan from public.workspace_members m
       join public.account_entitlements e on e.user_id = m.user_id
      where m.workspace_id = _workspace_id and m.role = 'owner'),
    (select p.plan from public.workspace_plans p where p.workspace_id = _workspace_id),
    'pijar');
$$;

create or replace function public.plan_member_limit(_plan text)
returns integer language sql immutable set search_path = '' as $$
  select case _plan when 'orbit' then 15 when 'rakit' then 8 else 5 end;
$$;
-- null = unlimited
create or replace function public.plan_project_limit(_plan text)
returns integer language sql immutable set search_path = '' as $$
  select case _plan when 'orbit' then null when 'rakit' then 5 else 1 end;
$$;
create or replace function public.plan_storage_bytes(_plan text)
returns bigint language sql immutable set search_path = '' as $$
  select (case _plan when 'orbit' then 20480 when 'rakit' then 5120 else 500 end)::bigint * 1048576;
$$;

create or replace function public.workspace_file_bytes(_workspace_id uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum(r.size_bytes), 0)::bigint from public.project_resources r
   where r.workspace_id = _workspace_id and r.kind = 'file';
$$;

create or replace function public.get_workspace_plan(_workspace_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_workspace_member(_workspace_id) then
    raise exception 'Not a member of this workspace' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'plan', public.workspace_plan_id(_workspace_id),
    'lifetime', exists (select 1 from public.workspace_members m join public.account_entitlements e on e.user_id = m.user_id
                         where m.workspace_id = _workspace_id and m.role = 'owner'),
    'storage_bytes', public.workspace_file_bytes(_workspace_id));
end;
$$;

-- ─── Members ───────────────────────────────────────────────────────────────
create or replace function public.enforce_member_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare _plan text;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.workspace_id::text, 9));
  _plan := public.workspace_plan_id(new.workspace_id);
  if (select count(*) from public.workspace_members m where m.workspace_id = new.workspace_id)
     >= public.plan_member_limit(_plan) then
    raise exception 'Batas anggota paket % tercapai (maksimal % orang). Paket berbayar segera hadir.',
      upper(_plan), public.plan_member_limit(_plan) using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger workspace_members_limit before insert on public.workspace_members
  for each row execute function public.enforce_member_limit();
-- No point creating an invite that can never be accepted.
create trigger workspace_invites_limit before insert on public.workspace_invites
  for each row execute function public.enforce_member_limit();

-- ─── Active projects (planning or active) ──────────────────────────────────
create or replace function public.enforce_project_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare _plan text; _limit integer;
begin
  if new.status not in ('planning', 'active') then return new; end if;
  if tg_op = 'UPDATE' and old.status in ('planning', 'active') and old.workspace_id = new.workspace_id then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.workspace_id::text, 9));
  _plan := public.workspace_plan_id(new.workspace_id);
  _limit := public.plan_project_limit(_plan);
  if _limit is not null and (select count(*) from public.projects p
       where p.workspace_id = new.workspace_id and p.id <> new.id and p.status in ('planning', 'active')) >= _limit then
    raise exception 'Batas proyek aktif paket % tercapai (maksimal %). Selesaikan atau arsipkan proyek lain dulu. Paket berbayar segera hadir.',
      upper(_plan), _limit using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger projects_limit before insert or update on public.projects
  for each row execute function public.enforce_project_limit();

-- ─── Storage ───────────────────────────────────────────────────────────────
-- Runs after resources_guard (name order), which reads the real size from Storage.
create or replace function public.enforce_storage_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare _plan text;
begin
  if new.kind <> 'file' then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.workspace_id::text, 9));
  _plan := public.workspace_plan_id(new.workspace_id);
  if public.workspace_file_bytes(new.workspace_id) + new.size_bytes > public.plan_storage_bytes(_plan) then
    raise exception 'Batas penyimpanan paket % tercapai. Hapus file yang tidak dipakai; paket berbayar segera hadir.',
      upper(_plan) using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger resources_quota before insert on public.project_resources
  for each row execute function public.enforce_storage_limit();

-- Also stop uploads that are never registered from growing without bound.
create or replace function public.workspace_storage_has_room(_workspace_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0) < public.plan_storage_bytes(public.workspace_plan_id(_workspace_id))
    from storage.objects o
   where o.bucket_id = 'project-files' and o.name like _workspace_id::text || '/%';
$$;
create policy "project-files: within plan storage" on storage.objects
  as restrictive for insert to authenticated
  with check (bucket_id <> 'project-files' or public.workspace_storage_has_room(public.storage_path_uuid(name, 1)));

-- ─── AI credits now follow the effective plan ──────────────────────────────
create or replace function public.get_ai_usage(_workspace_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  _plan text;
  _period date := public.ai_credit_period();
  _used integer;
begin
  if not public.is_workspace_member(_workspace_id) then
    raise exception 'Not a member of this workspace' using errcode = '42501';
  end if;
  _plan := public.workspace_plan_id(_workspace_id);
  select count(*) into _used from public.ai_credit_usage u
    where u.workspace_id = _workspace_id and u.period = _period and u.status = 'used';
  return jsonb_build_object('plan', _plan, 'limit', public.ai_credit_limit(_plan), 'used', _used,
    'resets_on', (_period + interval '1 month')::date);
end;
$$;

create or replace function public.reserve_ai_credit(_workspace_id uuid, _request_key uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  _uid uuid := auth.uid();
  _period date := public.ai_credit_period();
  _taken integer;
  _id uuid;
begin
  if _uid is null or not public.is_workspace_member(_workspace_id) then
    raise exception 'Not a member of this workspace' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(_workspace_id::text, 8));

  delete from public.ai_credit_usage u
    where u.workspace_id = _workspace_id and u.status = 'reserved' and u.created_at < now() - interval '2 minutes';

  if exists (select 1 from public.ai_credit_usage u
             where u.workspace_id = _workspace_id and u.user_id = _uid and u.request_key = _request_key) then
    return jsonb_build_object('status', 'duplicate');
  end if;

  select count(*) into _taken from public.ai_credit_usage u
    where u.workspace_id = _workspace_id and u.period = _period;
  if _taken >= public.ai_credit_limit(public.workspace_plan_id(_workspace_id)) then
    return jsonb_build_object('status', 'exhausted');
  end if;

  insert into public.ai_credit_usage (workspace_id, user_id, request_key, period)
    values (_workspace_id, _uid, _request_key, _period)
    returning id into _id;
  return jsonb_build_object('status', 'ok', 'id', _id);
end;
$$;

revoke execute on function public.workspace_plan_id(uuid) from public, anon, authenticated;
revoke execute on function public.plan_member_limit(text) from public, anon, authenticated;
revoke execute on function public.plan_project_limit(text) from public, anon, authenticated;
revoke execute on function public.plan_storage_bytes(text) from public, anon, authenticated;
revoke execute on function public.workspace_file_bytes(uuid) from public, anon, authenticated;
revoke execute on function public.enforce_member_limit() from public, anon, authenticated;
revoke execute on function public.enforce_project_limit() from public, anon, authenticated;
revoke execute on function public.enforce_storage_limit() from public, anon, authenticated;
revoke execute on function public.get_workspace_plan(uuid) from public, anon;
revoke execute on function public.workspace_storage_has_room(uuid) from public, anon;
grant execute on function public.get_workspace_plan(uuid) to authenticated;
-- Needed by the storage policy, which runs as the uploading user.
grant execute on function public.workspace_storage_has_room(uuid) to authenticated;
