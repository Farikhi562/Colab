-- P06: private per-account appearance and in-app notification preferences.
-- Additive and safe for existing profiles; no existing rows are rewritten.
create table public.account_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  preferences jsonb not null default '{"theme":"system","notifications":{"taskAssignments":true,"taskMentions":true,"messageMentions":true,"taskComments":true,"projectActivity":true,"deadlineReminders":true,"milestoneReminders":true}}'::jsonb
    check (jsonb_typeof(preferences) = 'object'),
  updated_at timestamptz not null default now()
);
insert into public.account_preferences (user_id) select id from public.profiles on conflict do nothing;
create trigger account_preferences_set_updated_at before update on public.account_preferences
  for each row execute function public.set_updated_at();
alter table public.account_preferences enable row level security;
revoke all on public.account_preferences from anon, authenticated;
grant select on public.account_preferences to authenticated;
grant update (preferences) on public.account_preferences to authenticated;
create policy "account preferences: self only" on public.account_preferences
  for select to authenticated using (user_id = (select auth.uid()));
create policy "account preferences: self update" on public.account_preferences
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create or replace function public.create_account_preferences()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.account_preferences (user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
create trigger profile_account_preferences after insert on public.profiles
  for each row execute function public.create_account_preferences();
revoke execute on function public.create_account_preferences() from public, anon, authenticated;

create or replace function public.notify(
  _recipient uuid, _workspace uuid, _type public.notification_type, _title text, _body text,
  _entity_type text, _entity_id uuid, _link text, _dedup text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  _prefs jsonb;
  _setting text;
begin
  if _recipient is null or _recipient = auth.uid() then return; end if;
  if _type <> 'WORKSPACE_INVITATION' and not exists (
    select 1 from public.workspace_members m where m.workspace_id = _workspace and m.user_id = _recipient
  ) then return; end if;

  _setting := case _type
    when 'TASK_ASSIGNED' then 'taskAssignments'
    when 'TASK_MENTIONED' then 'taskMentions'
    when 'MESSAGE_MENTIONED' then 'messageMentions'
    when 'TASK_COMMENTED' then 'taskComments'
    when 'TASK_STATUS_UPDATED' then 'projectActivity'
    when 'PROJECT_DEADLINE_APPROACHING' then 'deadlineReminders'
    when 'TASK_DEADLINE_APPROACHING' then 'deadlineReminders'
    when 'MILESTONE_DEADLINE_APPROACHING' then 'milestoneReminders'
    else null
  end;
  if _setting is not null then
    select p.preferences into _prefs from public.account_preferences p where p.user_id = _recipient;
    if _prefs #>> array['notifications', _setting] in ('false', '0') then return; end if;
  end if;

  insert into public.notifications (recipient_id, workspace_id, actor_id, type, title, body, entity_type, entity_id, link, deduplication_key)
  values (_recipient, _workspace, auth.uid(), _type, left(_title, 200), left(_body, 500), _entity_type, _entity_id, _link, _dedup)
  on conflict (recipient_id, deduplication_key) do nothing;
end;
$$;
revoke execute on function public.notify(uuid, uuid, public.notification_type, text, text, text, uuid, text, text) from public, anon, authenticated;
