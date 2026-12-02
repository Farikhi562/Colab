-- ═══════════════════════════════════════════════════════════════════════════
-- P03 — Notifications, richer activity events, comment mentions,
--        idempotent deadline reminders (for Supabase Cron / secured endpoint).
-- The existing public.activity_log table is reused (no duplicate table).
-- ═══════════════════════════════════════════════════════════════════════════

create type public.notification_type as enum (
  'TASK_ASSIGNED',
  'TASK_MENTIONED',
  'TASK_STATUS_UPDATED',
  'TASK_COMMENTED',
  'MESSAGE_MENTIONED',
  'PROJECT_DEADLINE_APPROACHING',
  'MILESTONE_DEADLINE_APPROACHING',
  'WORKSPACE_INVITATION',
  'TASK_DEADLINE_APPROACHING'
);

create table public.notifications (
  id                 uuid primary key default gen_random_uuid(),
  recipient_id       uuid not null references public.profiles (id) on delete cascade,
  workspace_id       uuid references public.workspaces (id) on delete cascade,
  actor_id           uuid references public.profiles (id) on delete set null,
  type               public.notification_type not null,
  title              text not null check (char_length(title) <= 200),
  body               text check (body is null or char_length(body) <= 500),
  entity_type        text not null,
  entity_id          uuid,
  link               text check (link is null or (link like '/%' and char_length(link) <= 300)),
  read_at            timestamptz,
  deduplication_key  text not null,
  created_at         timestamptz not null default now(),
  constraint notifications_dedup_unique unique (recipient_id, deduplication_key)
);
create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);
create index notifications_unread_idx on public.notifications (recipient_id) where read_at is null;

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy "notifications: recipients read own" on public.notifications
  for select to authenticated using (recipient_id = (select auth.uid()));
create policy "notifications: recipients mark own" on public.notifications
  for update to authenticated using (recipient_id = (select auth.uid())) with check (recipient_id = (select auth.uid()));
create policy "notifications: recipients delete own" on public.notifications
  for delete to authenticated using (recipient_id = (select auth.uid()));

-- Central writer. Never notifies the actor themself, and (except invitations)
-- never notifies someone outside the workspace. Duplicate keys are ignored.
create or replace function public.notify(
  _recipient uuid, _workspace uuid, _type public.notification_type, _title text, _body text,
  _entity_type text, _entity_id uuid, _link text, _dedup text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if _recipient is null or _recipient = auth.uid() then
    return;
  end if;
  if _type <> 'WORKSPACE_INVITATION' and not exists (
    select 1 from public.workspace_members m where m.workspace_id = _workspace and m.user_id = _recipient
  ) then
    return;
  end if;
  insert into public.notifications (recipient_id, workspace_id, actor_id, type, title, body, entity_type, entity_id, link, deduplication_key)
  values (_recipient, _workspace, auth.uid(), _type, left(_title, 200), left(_body, 500), _entity_type, _entity_id, _link, _dedup)
  on conflict (recipient_id, deduplication_key) do nothing;
end;
$$;

create or replace function public.actor_name()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select nullif(full_name, '') from public.profiles where id = auth.uid()), 'Someone');
$$;

create or replace function public.task_link(_t public.tasks)
returns text
language sql
immutable
set search_path = ''
as $$
  select '/w/' || _t.workspace_id || '/projects/' || _t.project_id || '/board?task=' || _t.id;
$$;

-- ─── Task notifications ─────────────────────────────────────────────────────
create or replace function public.tasks_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  _who text := public.actor_name();
  _labels jsonb := '{"todo":"To Do","in_progress":"In Progress","done":"Done"}';
  _r uuid;
begin
  if new.assignee_id is not null and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id) then
    perform public.notify(new.assignee_id, new.workspace_id, 'TASK_ASSIGNED',
      _who || ' assigned you a task', new.title, 'task', new.id, public.task_link(new),
      'task_assigned:' || new.id || ':' || new.assignee_id || ':' || txid_current());
  end if;

  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    foreach _r in array array_remove(array[new.created_by, new.assignee_id], null) loop
      perform public.notify(_r, new.workspace_id, 'TASK_STATUS_UPDATED',
        _who || ' moved a task to ' || (_labels ->> new.status::text), new.title, 'task', new.id, public.task_link(new),
        'task_status:' || new.id || ':' || new.status || ':' || _r || ':' || txid_current());
    end loop;
  end if;
  return new;
end;
$$;
create trigger tasks_notify after insert or update on public.tasks
  for each row execute function public.tasks_notify();

-- ─── Comment mentions + comment notifications ───────────────────────────────
alter table public.task_comments add column if not exists mentioned_user_ids uuid[] not null default '{}';

create or replace function public.task_comments_mentions_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  _ws uuid;
begin
  if tg_op = 'UPDATE' then
    new.mentioned_user_ids := old.mentioned_user_ids;
    return new;
  end if;
  select t.workspace_id into _ws from public.tasks t where t.id = new.task_id;
  select coalesce(array_agg(distinct u), '{}') into new.mentioned_user_ids from unnest(new.mentioned_user_ids) u;
  if exists (
    select 1 from unnest(new.mentioned_user_ids) u
    where not exists (select 1 from public.workspace_members m where m.workspace_id = _ws and m.user_id = u)
  ) then
    raise exception 'You can only mention members of this workspace' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger task_comments_mentions_guard before insert or update on public.task_comments
  for each row execute function public.task_comments_mentions_guard();

create or replace function public.task_comments_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  _t public.tasks;
  _who text := public.actor_name();
  _r uuid;
begin
  select * into _t from public.tasks where id = new.task_id;
  foreach _r in array new.mentioned_user_ids loop
    perform public.notify(_r, _t.workspace_id, 'TASK_MENTIONED',
      _who || ' mentioned you on a task', _t.title || ': ' || left(new.body, 140), 'task', _t.id, public.task_link(_t),
      'task_mention:' || new.id || ':' || _r);
  end loop;
  foreach _r in array array_remove(array[_t.assignee_id, _t.created_by], null) loop
    if not (_r = any (new.mentioned_user_ids)) then
      perform public.notify(_r, _t.workspace_id, 'TASK_COMMENTED',
        _who || ' commented on a task', _t.title || ': ' || left(new.body, 140), 'task', _t.id, public.task_link(_t),
        'task_comment:' || new.id || ':' || _r);
    end if;
  end loop;
  return new;
end;
$$;
create trigger task_comments_notify after insert on public.task_comments
  for each row execute function public.task_comments_notify();

-- ─── Message mention notifications ──────────────────────────────────────────
create or replace function public.message_mentions_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  _m public.messages;
  _channel text;
begin
  select * into _m from public.messages where id = new.message_id;
  select name into _channel from public.channels where id = _m.channel_id;
  perform public.notify(new.mentioned_user_id, _m.workspace_id, 'MESSAGE_MENTIONED',
    public.actor_name() || ' mentioned you in #' || _channel, left(_m.body, 200), 'message', _m.id,
    '/w/' || _m.workspace_id || '/chat/' || _m.channel_id || '?m=' || _m.id,
    'message_mention:' || _m.id || ':' || new.mentioned_user_id);
  return new;
end;
$$;
create trigger message_mentions_notify after insert on public.message_mentions
  for each row execute function public.message_mentions_notify();

-- ─── Invitations: notify an existing account + log activity ─────────────────
-- Same signature & behaviour as before, plus notification and activity.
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
  _ws_name text;
  _invitee uuid;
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

  insert into public.activity_log (workspace_id, actor_id, action, entity_type, entity_id, metadata)
  values (_workspace_id, _uid, 'member.invited', 'invite', _id,
          jsonb_build_object('role', _role, 'email', _email_norm, 'link_invite', _email_norm is null));

  if _email_norm is not null then
    select p.id into _invitee from public.profiles p where lower(p.email) = _email_norm limit 1;
    if _invitee is not null then
      select name into _ws_name from public.workspaces where id = _workspace_id;
      -- The link (with token) is visible only to the invited recipient.
      perform public.notify(_invitee, _workspace_id, 'WORKSPACE_INVITATION',
        public.actor_name() || ' invited you to ' || _ws_name, 'Join as ' || _role || '. Expires ' || to_char(_expires, 'DD Mon YYYY'),
        'invite', _id, '/invite/' || _token, 'invite:' || _id);
    end if;
  end if;

  return query select _id, _token, _expires;
end;
$$;

-- ─── Extra activity events ──────────────────────────────────────────────────
create or replace function public.tasks_activity_extra()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.due_date is distinct from old.due_date then
    perform public.log_activity(new.workspace_id, new.project_id, 'task.due_changed', 'task', new.id,
      jsonb_build_object('title', new.title, 'from', old.due_date, 'to', new.due_date));
  end if;
  if new.priority is distinct from old.priority then
    perform public.log_activity(new.workspace_id, new.project_id, 'task.priority_changed', 'task', new.id,
      jsonb_build_object('title', new.title, 'from', old.priority, 'to', new.priority));
  end if;
  return new;
end;
$$;
create trigger tasks_activity_extra after update on public.tasks
  for each row execute function public.tasks_activity_extra();

create or replace function public.tasks_activity_from_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.source_message_id is not null then
    perform public.log_activity(new.workspace_id, new.project_id, 'task.created_from_message', 'task', new.id,
      jsonb_build_object('title', new.title, 'message_id', new.source_message_id));
  end if;
  return new;
end;
$$;
create trigger tasks_activity_from_message after insert on public.tasks
  for each row execute function public.tasks_activity_from_message();

create or replace function public.projects_activity_extra()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.submission_deadline is distinct from old.submission_deadline
     or new.registration_deadline is distinct from old.registration_deadline then
    perform public.log_activity(new.workspace_id, new.id, 'project.deadline_changed', 'project', new.id,
      jsonb_build_object('name', new.name, 'registration', new.registration_deadline, 'submission', new.submission_deadline));
  end if;
  return new;
end;
$$;
create trigger projects_activity_extra after update on public.projects
  for each row execute function public.projects_activity_extra();

create or replace function public.milestones_activity_extra()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  _ws uuid;
begin
  if (new.title is distinct from old.title or new.due_date is distinct from old.due_date
      or (new.status is distinct from old.status and new.status <> 'completed')) then
    select workspace_id into _ws from public.projects where id = new.project_id;
    perform public.log_activity(_ws, new.project_id, 'milestone.updated', 'milestone', new.id,
      jsonb_build_object('title', new.title, 'due_date', new.due_date, 'status', new.status));
  end if;
  return new;
end;
$$;
create trigger milestones_activity_extra after update on public.project_milestones
  for each row execute function public.milestones_activity_extra();

create or replace function public.members_activity_extra()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  _name text;
begin
  -- Skip when the whole workspace is being deleted.
  if not exists (select 1 from public.workspaces where id = coalesce(new.workspace_id, old.workspace_id)) then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' and new.role is distinct from old.role then
    select full_name into _name from public.profiles where id = new.user_id;
    perform public.log_activity(new.workspace_id, null, 'member.role_changed', 'member', new.user_id,
      jsonb_build_object('name', _name, 'from', old.role, 'to', new.role));
  elsif tg_op = 'DELETE' then
    select full_name into _name from public.profiles where id = old.user_id;
    perform public.log_activity(old.workspace_id, null,
      case when old.user_id = auth.uid() then 'member.left' else 'member.removed' end, 'member', old.user_id,
      jsonb_build_object('name', _name));
  end if;
  return coalesce(new, old);
end;
$$;
create trigger members_activity_extra after update or delete on public.workspace_members
  for each row execute function public.members_activity_extra();

create or replace function public.channels_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not new.is_default and new.project_id is null then
    perform public.log_activity(new.workspace_id, null, 'channel.created', 'channel', new.id,
      jsonb_build_object('name', new.name));
  end if;
  return new;
end;
$$;
create trigger channels_activity after insert on public.channels
  for each row execute function public.channels_activity();

-- Discussion activity, throttled to one entry per sender per channel per 15 min.
create or replace function public.messages_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  _c public.channels;
begin
  select * into _c from public.channels where id = new.channel_id;
  if not exists (
    select 1 from public.activity_log a
    where a.workspace_id = new.workspace_id and a.actor_id = new.sender_id and a.action = 'message.sent'
      and a.entity_id = new.channel_id and a.created_at > now() - interval '15 minutes'
  ) then
    insert into public.activity_log (workspace_id, project_id, actor_id, action, entity_type, entity_id, metadata)
    values (new.workspace_id, _c.project_id, new.sender_id, 'message.sent', 'channel', new.channel_id,
            jsonb_build_object('channel', _c.name, 'excerpt', left(new.body, 120), 'message_id', new.id));
  end if;
  return new;
end;
$$;
create trigger messages_activity after insert on public.messages
  for each row execute function public.messages_activity();

create index if not exists activity_log_action_idx on public.activity_log (workspace_id, action, created_at desc);

-- ─── Deadline reminders (idempotent) ────────────────────────────────────────
-- Creates at most one reminder per (recipient, item, deadline value).
-- Safe to run as often as you like (e.g. hourly via Supabase Cron).
create or replace function public.generate_deadline_reminders(_now timestamptz default now(), _tz text default 'Asia/Jakarta')
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  _today date := (_now at time zone _tz)::date;
  _tomorrow date := ((_now + interval '24 hours') at time zone _tz)::date;
  _before integer;
  _after integer;
  _r record;
begin
  select count(*) into _before from public.notifications;

  -- Tasks due today/tomorrow → assignee (if still a member and task not done).
  for _r in
    select t.*, p.name as project_name from public.tasks t
    join public.projects p on p.id = t.project_id
    where t.status <> 'done' and t.assignee_id is not null and t.due_date between _today and _tomorrow
      and p.status not in ('completed', 'archived')
  loop
    perform public.notify(_r.assignee_id, _r.workspace_id, 'TASK_DEADLINE_APPROACHING',
      case when _r.due_date = _today then 'Task due today' else 'Task due tomorrow' end,
      _r.title || ' · ' || _r.project_name, 'task', _r.id,
      '/w/' || _r.workspace_id || '/projects/' || _r.project_id || '/board?task=' || _r.id,
      'task_due:' || _r.id || ':' || _r.due_date);
  end loop;

  -- Competition deadlines within 24h → every workspace member.
  for _r in
    select p.id, p.workspace_id, p.name, d.kind, d.at, m.user_id
    from public.projects p
    cross join lateral (values ('registration', p.registration_deadline), ('submission', p.submission_deadline)) as d(kind, at)
    join public.workspace_members m on m.workspace_id = p.workspace_id
    where d.at is not null and d.at > _now and d.at <= _now + interval '24 hours'
      and p.status not in ('completed', 'archived')
      and not (d.kind = 'submission' and p.status = 'submitted')
  loop
    perform public.notify(_r.user_id, _r.workspace_id, 'PROJECT_DEADLINE_APPROACHING',
      initcap(_r.kind) || ' closes in less than 24 hours', _r.name, 'project', _r.id,
      '/w/' || _r.workspace_id || '/projects/' || _r.id,
      'project_deadline:' || _r.id || ':' || _r.kind || ':' || extract(epoch from _r.at)::bigint);
  end loop;

  -- Milestones due today/tomorrow → every workspace member.
  for _r in
    select ms.id, ms.title, ms.due_date, p.id as project_id, p.workspace_id, p.name as project_name, m.user_id
    from public.project_milestones ms
    join public.projects p on p.id = ms.project_id
    join public.workspace_members m on m.workspace_id = p.workspace_id
    where ms.status <> 'completed' and ms.due_date between _today and _tomorrow
      and p.status not in ('completed', 'archived')
  loop
    perform public.notify(_r.user_id, _r.workspace_id, 'MILESTONE_DEADLINE_APPROACHING',
      'Milestone due ' || case when _r.due_date = _today then 'today' else 'tomorrow' end,
      _r.title || ' · ' || _r.project_name, 'milestone', _r.id,
      '/w/' || _r.workspace_id || '/projects/' || _r.project_id || '/milestones',
      'milestone_due:' || _r.id || ':' || _r.due_date);
  end loop;

  select count(*) into _after from public.notifications;
  return _after - _before;
end;
$$;

-- Secret-protected entry point for an external scheduler (e.g. Vercel Cron)
-- calling /api/cron/deadline-reminders. The secret's SHA-256 is stored in a
-- schema that the API does not expose.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.scheduler_secrets (
  name         text primary key,
  secret_hash  text not null,
  created_at   timestamptz not null default now()
);

create or replace function public.run_scheduled_reminders(_secret text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if _secret is null or char_length(_secret) < 32 or not exists (
    select 1 from private.scheduler_secrets s
    where s.name = 'deadline_reminders'
      and s.secret_hash = encode(extensions.digest(convert_to(_secret, 'UTF8'), 'sha256'), 'hex')
  ) then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;
  return public.generate_deadline_reminders();
end;
$$;

-- ─── Privileges ─────────────────────────────────────────────────────────────
revoke execute on function public.notify(uuid, uuid, public.notification_type, text, text, text, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.generate_deadline_reminders(timestamptz, text) from public, anon, authenticated;
revoke execute on function public.actor_name() from public, anon, authenticated;
revoke execute on function public.task_link(public.tasks) from public, anon, authenticated;
revoke execute on function public.run_scheduled_reminders(text) from public;
grant execute on function public.run_scheduled_reminders(text) to anon, authenticated;

-- ─── Realtime ───────────────────────────────────────────────────────────────
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;
