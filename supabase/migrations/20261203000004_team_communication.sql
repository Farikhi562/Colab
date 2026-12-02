-- ═══════════════════════════════════════════════════════════════════════════
-- P02 — Team communication: channels, messages, replies, mentions,
--        message → task links. Additive only; no existing data is modified
--        except backfilling channels for existing workspaces/projects.
-- ═══════════════════════════════════════════════════════════════════════════

create extension if not exists pg_trgm with schema extensions;

-- ─── Helpers ────────────────────────────────────────────────────────────────
create or replace function public.slugify_channel(_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    nullif(left(trim(both '-' from regexp_replace(lower(coalesce(_text, '')), '[^a-z0-9]+', '-', 'g')), 40), ''),
    'channel'
  );
$$;

-- ─── channels ───────────────────────────────────────────────────────────────
-- Workspace channels have project_id NULL; project channels reference a project.
create table public.channels (
  id               uuid primary key default gen_random_uuid(),
  workspace_id     uuid not null references public.workspaces (id) on delete cascade,
  project_id       uuid unique references public.projects (id) on delete cascade,
  name             text not null check (name ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  description      text check (description is null or char_length(description) <= 280),
  is_default       boolean not null default false,
  created_by       uuid references public.profiles (id) on delete set null,
  last_message_at  timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint channels_name_unique unique (workspace_id, name)
);
create index channels_workspace_idx on public.channels (workspace_id);

create trigger channels_set_updated_at
  before update on public.channels
  for each row execute function public.set_updated_at();

-- Returns a channel name that is unique within the workspace.
create or replace function public.unique_channel_name(_workspace_id uuid, _base text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  _name text := public.slugify_channel(_base);
  _try text := _name;
  _n integer := 1;
begin
  while exists (select 1 from public.channels c where c.workspace_id = _workspace_id and c.name = _try) loop
    _n := _n + 1;
    _try := left(_name, 36) || '-' || _n;
  end loop;
  return _try;
end;
$$;

create or replace function public.channels_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Client writes run as the `authenticated` role; system triggers run as the
  -- (SECURITY DEFINER) function owner and may set protected fields.
  if tg_op = 'INSERT' then
    if current_user in ('authenticated', 'anon') then
      new.created_by := auth.uid();
      -- Only the system creates default / project channels.
      new.is_default := false;
      new.project_id := null;
    end if;
  else
    new.workspace_id := old.workspace_id;
    new.project_id := old.project_id;
    new.is_default := old.is_default;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    if old.is_default and new.name <> old.name and current_user in ('authenticated', 'anon') then
      raise exception 'Default channels cannot be renamed' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
create trigger channels_guard before insert or update on public.channels
  for each row execute function public.channels_guard();

-- Default channels for every new workspace.
create or replace function public.workspaces_create_default_channels()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.channels (workspace_id, name, description, is_default, created_by)
  values
    (new.id, 'general', 'Ngobrol santai & koordinasi tim. Everyone is here.', true, new.created_by),
    (new.id, 'announcements', 'Important updates from the team leads.', false, new.created_by)
  on conflict (workspace_id, name) do nothing;
  return new;
end;
$$;
create trigger workspaces_create_default_channels after insert on public.workspaces
  for each row execute function public.workspaces_create_default_channels();

-- Project discussion channel for every new project.
create or replace function public.projects_create_channel()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.channels (workspace_id, project_id, name, description, created_by)
  values (
    new.workspace_id, new.id,
    public.unique_channel_name(new.workspace_id, coalesce(new.competition_name, new.name)),
    left('Discussion for ' || new.name, 280),
    new.created_by
  )
  on conflict (project_id) do nothing;
  return new;
end;
$$;
create trigger projects_create_channel after insert on public.projects
  for each row execute function public.projects_create_channel();

-- Backfill channels for data created before this migration.
insert into public.channels (workspace_id, name, description, is_default, created_by)
select w.id, 'general', 'Ngobrol santai & koordinasi tim. Everyone is here.', true, w.created_by
from public.workspaces w
on conflict (workspace_id, name) do nothing;

insert into public.channels (workspace_id, name, description, created_by)
select w.id, 'announcements', 'Important updates from the team leads.', w.created_by
from public.workspaces w
on conflict (workspace_id, name) do nothing;

do $$
declare
  _p record;
begin
  for _p in select p.* from public.projects p
            where not exists (select 1 from public.channels c where c.project_id = p.id)
            order by p.created_at loop
    insert into public.channels (workspace_id, project_id, name, description, created_by)
    values (_p.workspace_id, _p.id, public.unique_channel_name(_p.workspace_id, coalesce(_p.competition_name, _p.name)),
            left('Discussion for ' || _p.name, 280), _p.created_by);
  end loop;
end;
$$;

-- ─── messages ───────────────────────────────────────────────────────────────
create table public.messages (
  id            uuid primary key default gen_random_uuid(),
  channel_id    uuid not null references public.channels (id) on delete cascade,
  -- Denormalised for RLS & search; always derived from channel_id by trigger.
  workspace_id  uuid not null references public.workspaces (id) on delete cascade,
  sender_id     uuid references public.profiles (id) on delete set null,
  body          text not null default '',
  reply_to_id   uuid references public.messages (id) on delete set null,
  edited_at     timestamptz,
  deleted_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint messages_body_check check (
    (deleted_at is not null and body = '') or (deleted_at is null and char_length(btrim(body)) between 1 and 4000)
  )
);
create index messages_channel_created_idx on public.messages (channel_id, created_at desc, id desc);
create index messages_workspace_created_idx on public.messages (workspace_id, created_at desc);
create index messages_reply_idx on public.messages (reply_to_id) where reply_to_id is not null;
create index messages_body_trgm_idx on public.messages using gin (body extensions.gin_trgm_ops) where deleted_at is null;

create trigger messages_set_updated_at
  before update on public.messages
  for each row execute function public.set_updated_at();

create or replace function public.messages_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  _ws uuid;
begin
  if tg_op = 'INSERT' then
    select c.workspace_id into _ws from public.channels c where c.id = new.channel_id;
    if _ws is null then
      raise exception 'Channel not found' using errcode = 'P0002';
    end if;
    new.workspace_id := _ws;
    if auth.uid() is not null then
      new.sender_id := auth.uid();
    end if;
    new.edited_at := null;
    new.deleted_at := null;
    -- clock_timestamp() (not now()) keeps ordering strict even for several
    -- messages inserted in one transaction, so keyset pagination never skips.
    new.created_at := clock_timestamp();
    new.body := btrim(new.body);
    if new.reply_to_id is not null and not exists (
      select 1 from public.messages r
      where r.id = new.reply_to_id and r.channel_id = new.channel_id and r.deleted_at is null
    ) then
      raise exception 'You can only reply to a message in the same channel' using errcode = '23514';
    end if;
    return new;
  end if;

  -- UPDATE: structural fields are immutable.
  new.channel_id := old.channel_id;
  new.workspace_id := old.workspace_id;
  new.sender_id := old.sender_id;
  new.reply_to_id := old.reply_to_id;
  new.created_at := old.created_at;

  if old.deleted_at is not null then
    raise exception 'Deleted messages cannot be changed' using errcode = '42501';
  end if;

  if new.deleted_at is not null then
    -- Soft delete keeps the row so replies never point at nothing.
    new.deleted_at := now();
    new.body := '';
    new.edited_at := old.edited_at;
    return new;
  end if;

  if new.body is distinct from old.body then
    if auth.uid() is not null and auth.uid() is distinct from old.sender_id then
      raise exception 'You can only edit your own messages' using errcode = '42501';
    end if;
    new.body := btrim(new.body);
    new.edited_at := now();
  end if;
  return new;
end;
$$;
create trigger messages_guard before insert or update on public.messages
  for each row execute function public.messages_guard();

create or replace function public.messages_after_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.channels set last_message_at = new.created_at where id = new.channel_id;
  elsif new.deleted_at is not null and old.deleted_at is null then
    delete from public.message_mentions where message_id = new.id;
  end if;
  return new;
end;
$$;

-- ─── message_mentions ───────────────────────────────────────────────────────
create table public.message_mentions (
  id                 uuid primary key default gen_random_uuid(),
  message_id         uuid not null references public.messages (id) on delete cascade,
  mentioned_user_id  uuid not null references public.profiles (id) on delete cascade,
  workspace_id       uuid not null references public.workspaces (id) on delete cascade,
  created_at         timestamptz not null default now(),
  constraint message_mentions_unique unique (message_id, mentioned_user_id)
);
create index message_mentions_user_idx on public.message_mentions (mentioned_user_id, created_at desc);

create trigger messages_after_write after insert or update on public.messages
  for each row execute function public.messages_after_write();

create or replace function public.message_mentions_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  _msg public.messages;
begin
  select * into _msg from public.messages m where m.id = new.message_id;
  if _msg.id is null or _msg.deleted_at is not null then
    raise exception 'Message not found' using errcode = 'P0002';
  end if;
  if auth.uid() is not null and _msg.sender_id is distinct from auth.uid() then
    raise exception 'Only the sender can mention people in a message' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = _msg.workspace_id and wm.user_id = new.mentioned_user_id
  ) then
    raise exception 'You can only mention members of this workspace' using errcode = '23514';
  end if;
  new.workspace_id := _msg.workspace_id;
  return new;
end;
$$;
create trigger message_mentions_guard before insert on public.message_mentions
  for each row execute function public.message_mentions_guard();

-- ─── tasks.source_message_id ────────────────────────────────────────────────
alter table public.tasks
  add column if not exists source_message_id uuid references public.messages (id) on delete set null;
create index if not exists tasks_source_message_idx on public.tasks (source_message_id) where source_message_id is not null;

-- Runs after tasks_guard (alphabetical), so workspace_id is already derived.
create or replace function public.tasks_source_message_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.source_message_id := old.source_message_id;
    return new;
  end if;
  if new.source_message_id is not null and not exists (
    select 1 from public.messages m
    where m.id = new.source_message_id and m.workspace_id = new.workspace_id and m.deleted_at is null
  ) then
    raise exception 'The source message must belong to the same workspace as the project' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger tasks_source_message_guard before insert or update on public.tasks
  for each row execute function public.tasks_source_message_guard();

-- ─── RPCs (SECURITY INVOKER: RLS still applies) ─────────────────────────────
create or replace function public.send_message(
  _channel_id uuid, _body text, _reply_to_id uuid default null, _mention_ids uuid[] default '{}'
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  _id uuid;
begin
  insert into public.messages (channel_id, body, reply_to_id)
  values (_channel_id, _body, _reply_to_id)
  returning id into _id;

  insert into public.message_mentions (message_id, mentioned_user_id)
  select distinct _id, u from unnest(coalesce(_mention_ids, '{}')) as u
  on conflict do nothing;

  return _id;
end;
$$;

create or replace function public.edit_message(_message_id uuid, _body text, _mention_ids uuid[] default '{}')
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  _count integer;
begin
  update public.messages set body = _body where id = _message_id and sender_id = auth.uid() and deleted_at is null;
  get diagnostics _count = row_count;
  if _count = 0 then
    raise exception 'You can only edit your own messages' using errcode = '42501';
  end if;
  delete from public.message_mentions
  where message_id = _message_id and not (mentioned_user_id = any (coalesce(_mention_ids, '{}')));
  insert into public.message_mentions (message_id, mentioned_user_id)
  select distinct _message_id, u from unnest(coalesce(_mention_ids, '{}')) as u
  on conflict do nothing;
end;
$$;

-- ─── RLS ────────────────────────────────────────────────────────────────────
alter table public.channels enable row level security;
alter table public.messages enable row level security;
alter table public.message_mentions enable row level security;

revoke all on public.channels, public.messages, public.message_mentions from anon, authenticated;
grant select, delete on public.channels to authenticated;
grant insert (workspace_id, name, description) on public.channels to authenticated;
grant update (name, description) on public.channels to authenticated;
grant select on public.messages to authenticated;
grant insert (channel_id, body, reply_to_id) on public.messages to authenticated;
grant update (body, deleted_at) on public.messages to authenticated;
grant select, insert, delete on public.message_mentions to authenticated;

create policy "channels: members can read" on public.channels
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "channels: owners/admins can create workspace channels" on public.channels
  for insert to authenticated
  with check (project_id is null and public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[]));

create policy "channels: owners/admins can edit" on public.channels
  for update to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[]))
  with check (public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[]));

create policy "channels: owners/admins can delete custom workspace channels" on public.channels
  for delete to authenticated
  using (
    not is_default and project_id is null
    and public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[])
  );

create policy "messages: members can read" on public.messages
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "messages: members send as themselves" on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.is_workspace_member(workspace_id)
  );

-- Senders edit/delete their own; owners/admins may delete (moderate) any.
create policy "messages: sender or admins can update" on public.messages
  for update to authenticated
  using (
    public.is_workspace_member(workspace_id)
    and (sender_id = (select auth.uid())
         or public.has_workspace_role(workspace_id, array['owner', 'admin']::public.workspace_role[]))
  )
  with check (public.is_workspace_member(workspace_id));

create policy "mentions: members can read" on public.message_mentions
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "mentions: sender can add" on public.message_mentions
  for insert to authenticated
  with check (exists (select 1 from public.messages m where m.id = message_id and m.sender_id = (select auth.uid())));

create policy "mentions: sender can remove" on public.message_mentions
  for delete to authenticated
  using (exists (select 1 from public.messages m where m.id = message_id and m.sender_id = (select auth.uid())));

revoke execute on function public.send_message(uuid, text, uuid, uuid[]) from public, anon;
revoke execute on function public.edit_message(uuid, text, uuid[]) from public, anon;
revoke execute on function public.unique_channel_name(uuid, text) from public, anon, authenticated;
grant execute on function public.send_message(uuid, text, uuid, uuid[]) to authenticated;
grant execute on function public.edit_message(uuid, text, uuid[]) to authenticated;

-- ─── Realtime ───────────────────────────────────────────────────────────────
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages, public.channels;
  end if;
end;
$$;
