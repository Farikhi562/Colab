-- AI credits: a shared monthly pool per workspace. Additive only; no existing
-- rows change. A workspace without a plan row is on PIJAR.
-- 1 successful AI request = 1 credit. Months follow Asia/Jakarta.

create table public.workspace_plans (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  plan text not null default 'pijar' check (plan in ('pijar', 'rakit', 'orbit')),
  updated_at timestamptz not null default now()
);

create table public.ai_credit_usage (
  id uuid primary key default gen_random_uuid(),  -- reservation token, server only
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  request_key uuid not null,                      -- one per user submission
  period date not null,
  status text not null default 'reserved' check (status in ('reserved', 'used')),
  created_at timestamptz not null default now(),
  unique (workspace_id, user_id, request_key)
);
create index ai_credit_usage_period_idx on public.ai_credit_usage (workspace_id, period);

-- No direct access for clients: plans and usage change only through the
-- functions below (plans only by a database administrator).
alter table public.workspace_plans enable row level security;
alter table public.ai_credit_usage enable row level security;
revoke all on public.workspace_plans from anon, authenticated;
revoke all on public.ai_credit_usage from anon, authenticated;

create or replace function public.ai_credit_limit(_plan text)
returns integer language sql immutable set search_path = '' as $$
  select case _plan when 'orbit' then 1000 when 'rakit' then 300 else 60 end;
$$;

create or replace function public.ai_credit_period()
returns date language sql stable set search_path = '' as $$
  select date_trunc('month', now() at time zone 'Asia/Jakarta')::date;
$$;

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
  select p.plan into _plan from public.workspace_plans p where p.workspace_id = _workspace_id;
  _plan := coalesce(_plan, 'pijar');
  select count(*) into _used from public.ai_credit_usage u
    where u.workspace_id = _workspace_id and u.period = _period and u.status = 'used';
  return jsonb_build_object(
    'plan', _plan,
    'limit', public.ai_credit_limit(_plan),
    'used', _used,
    'resets_on', (_period + interval '1 month')::date
  );
end;
$$;

-- Holds one credit before the provider is called, so parallel requests cannot
-- exceed the pool. Unfinished reservations expire after two minutes.
create or replace function public.reserve_ai_credit(_workspace_id uuid, _request_key uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  _uid uuid := auth.uid();
  _plan text;
  _period date := public.ai_credit_period();
  _taken integer;
  _id uuid;
begin
  if _uid is null or not public.is_workspace_member(_workspace_id) then
    raise exception 'Not a member of this workspace' using errcode = '42501';
  end if;
  -- One reservation at a time per workspace.
  perform pg_advisory_xact_lock(hashtextextended(_workspace_id::text, 8));

  delete from public.ai_credit_usage u
    where u.workspace_id = _workspace_id and u.status = 'reserved' and u.created_at < now() - interval '2 minutes';

  if exists (select 1 from public.ai_credit_usage u
             where u.workspace_id = _workspace_id and u.user_id = _uid and u.request_key = _request_key) then
    return jsonb_build_object('status', 'duplicate');
  end if;

  select p.plan into _plan from public.workspace_plans p where p.workspace_id = _workspace_id;
  select count(*) into _taken from public.ai_credit_usage u
    where u.workspace_id = _workspace_id and u.period = _period;
  if _taken >= public.ai_credit_limit(coalesce(_plan, 'pijar')) then
    return jsonb_build_object('status', 'exhausted');
  end if;

  insert into public.ai_credit_usage (workspace_id, user_id, request_key, period)
    values (_workspace_id, _uid, _request_key, _period)
    returning id into _id;
  return jsonb_build_object('status', 'ok', 'id', _id);
end;
$$;

create or replace function public.confirm_ai_credit(_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.ai_credit_usage set status = 'used' where id = _id and user_id = auth.uid();
$$;

-- Only an unconfirmed reservation can be released; used credits stay used.
create or replace function public.release_ai_credit(_id uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.ai_credit_usage where id = _id and user_id = auth.uid() and status = 'reserved';
$$;

revoke execute on function public.ai_credit_limit(text) from public, anon, authenticated;
revoke execute on function public.ai_credit_period() from public, anon, authenticated;
revoke execute on function public.get_ai_usage(uuid) from public, anon;
revoke execute on function public.reserve_ai_credit(uuid, uuid) from public, anon;
revoke execute on function public.confirm_ai_credit(uuid) from public, anon;
revoke execute on function public.release_ai_credit(uuid) from public, anon;
grant execute on function public.get_ai_usage(uuid) to authenticated;
grant execute on function public.reserve_ai_credit(uuid, uuid) to authenticated;
grant execute on function public.confirm_ai_credit(uuid) to authenticated;
grant execute on function public.release_ai_credit(uuid) to authenticated;
