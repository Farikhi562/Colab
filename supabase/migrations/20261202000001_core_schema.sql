-- ═══════════════════════════════════════════════════════════════════════════
-- Competition Workspace — core schema
-- Entities: profiles, workspaces, workspace_members, workspace_invites,
--           projects, project_milestones, tasks, task_comments, activity_log
-- ═══════════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto with schema extensions;

-- ─── Enums ──────────────────────────────────────────────────────────────────
create type public.workspace_role   as enum ('owner', 'admin', 'member');
create type public.project_status   as enum ('planning', 'active', 'submitted', 'completed', 'archived');
create type public.milestone_status as enum ('pending', 'in_progress', 'completed');
create type public.task_status      as enum ('todo', 'in_progress', 'done');
create type public.task_priority    as enum ('low', 'medium', 'high');

-- ─── Generic helpers ────────────────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ─── profiles ───────────────────────────────────────────────────────────────
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  full_name   text not null default '' check (char_length(full_name) <= 80),
  avatar_url  text check (avatar_url is null or char_length(avatar_url) <= 1024),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index profiles_email_idx on public.profiles (lower(email));

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile whenever a user signs up through Supabase Auth.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, ''), '@', 1)), 80),
    nullif(new.raw_user_meta_data ->> 'avatar_url', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profile email in sync with auth email changes.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = coalesce(new.email, '') where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.handle_user_email_change();

-- ─── workspaces ─────────────────────────────────────────────────────────────
create table public.workspaces (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(btrim(name)) between 2 and 60),
  description  text check (description is null or char_length(description) <= 280),
  icon         text not null default '🚀' check (char_length(icon) between 1 and 16),
  color        text not null default 'violet'
               check (color in ('violet', 'blue', 'mint', 'peach', 'pink', 'amber', 'slate')),
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create trigger workspaces_set_updated_at
  before update on public.workspaces
  for each row execute function public.set_updated_at();

-- ─── workspace_members ──────────────────────────────────────────────────────
create table public.workspace_members (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.workspaces (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  role          public.workspace_role not null default 'member',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint workspace_members_unique unique (workspace_id, user_id)
);
create index workspace_members_user_idx on public.workspace_members (user_id);
-- Exactly one owner per workspace (at most one enforced here; RPCs keep at least one).
create unique index workspace_members_one_owner on public.workspace_members (workspace_id) where role = 'owner';

create trigger workspace_members_set_updated_at
  before update on public.workspace_members
  for each row execute function public.set_updated_at();

-- ─── workspace_invites ──────────────────────────────────────────────────────
-- Only a SHA-256 hash of the token is stored. The raw token is returned once,
-- at creation time, to the inviter.
create table public.workspace_invites (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.workspaces (id) on delete cascade,
  token_hash    text not null unique,
  email         text check (email is null or (char_length(email) <= 254 and email = lower(email) and email like '%_@_%')),
  role          public.workspace_role not null default 'member' check (role in ('admin', 'member')),
  max_uses      integer check (max_uses is null or max_uses between 1 and 100),
  use_count     integer not null default 0 check (use_count >= 0),
  expires_at    timestamptz not null,
  revoked_at    timestamptz,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index workspace_invites_workspace_idx on public.workspace_invites (workspace_id, created_at desc);

create trigger workspace_invites_set_updated_at
  before update on public.workspace_invites
  for each row execute function public.set_updated_at();

-- ─── projects ───────────────────────────────────────────────────────────────
create table public.projects (
  id                     uuid primary key default gen_random_uuid(),
  workspace_id           uuid not null references public.workspaces (id) on delete cascade,
  name                   text not null check (char_length(btrim(name)) between 2 and 100),
  competition_name       text check (competition_name is null or char_length(competition_name) <= 120),
  category               text check (category is null or char_length(category) <= 80),
  organizer              text check (organizer is null or char_length(organizer) <= 120),
  description            text check (description is null or char_length(description) <= 2000),
  icon                   text not null default '🏆' check (char_length(icon) between 1 and 16),
  color                  text not null default 'violet'
                         check (color in ('violet', 'blue', 'mint', 'peach', 'pink', 'amber', 'slate')),
  registration_deadline  timestamptz,
  submission_deadline    timestamptz,
  status                 public.project_status not null default 'planning',
  created_by             uuid references public.profiles (id) on delete set null,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint projects_deadline_order check (
    registration_deadline is null or submission_deadline is null or registration_deadline <= submission_deadline
  )
);
create index projects_workspace_idx on public.projects (workspace_id, created_at desc);

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- ─── project_milestones ─────────────────────────────────────────────────────
create table public.project_milestones (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects (id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 1 and 120),
  description  text check (description is null or char_length(description) <= 1000),
  due_date     date,
  status       public.milestone_status not null default 'pending',
  position     integer not null default 0,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index project_milestones_project_idx on public.project_milestones (project_id, position);

create trigger project_milestones_set_updated_at
  before update on public.project_milestones
  for each row execute function public.set_updated_at();

-- ─── tasks ──────────────────────────────────────────────────────────────────
create table public.tasks (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects (id) on delete cascade,
  -- Denormalised for fast RLS checks; always derived from project_id by trigger.
  workspace_id  uuid not null references public.workspaces (id) on delete cascade,
  title         text not null check (char_length(btrim(title)) between 1 and 200),
  description   text check (description is null or char_length(description) <= 5000),
  assignee_id   uuid references public.profiles (id) on delete set null,
  priority      public.task_priority not null default 'medium',
  status        public.task_status not null default 'todo',
  due_date      date,
  position      double precision not null default 0,
  completed_at  timestamptz,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index tasks_project_status_idx on public.tasks (project_id, status, position);
create index tasks_assignee_idx on public.tasks (assignee_id) where assignee_id is not null;
create index tasks_workspace_idx on public.tasks (workspace_id);

create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

-- ─── task_comments ──────────────────────────────────────────────────────────
create table public.task_comments (
  id          uuid primary key default gen_random_uuid(),
  task_id     uuid not null references public.tasks (id) on delete cascade,
  author_id   uuid references public.profiles (id) on delete set null,
  body        text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index task_comments_task_idx on public.task_comments (task_id, created_at);

create trigger task_comments_set_updated_at
  before update on public.task_comments
  for each row execute function public.set_updated_at();

-- ─── activity_log ───────────────────────────────────────────────────────────
-- Written only by SECURITY DEFINER triggers, never directly by clients.
create table public.activity_log (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.workspaces (id) on delete cascade,
  project_id    uuid references public.projects (id) on delete cascade,
  actor_id      uuid references public.profiles (id) on delete set null,
  action        text not null,
  entity_type   text not null,
  entity_id     uuid,
  metadata      jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);
create index activity_log_workspace_idx on public.activity_log (workspace_id, created_at desc);
create index activity_log_project_idx on public.activity_log (project_id, created_at desc) where project_id is not null;
