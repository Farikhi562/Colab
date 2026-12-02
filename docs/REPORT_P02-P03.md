# Implementation & Testing Report — P02 (Team Communication) + P03 (Dashboard & Notifications)

**Date:** 2 Dec 2026 · Builds on the P0–P1 codebase (report: `docs/REPORT_P0-P1.md`) · Stack unchanged: Next.js 15 · React 19 · TypeScript (strict) · Tailwind 4 · shadcn/ui-style · Supabase (Postgres, Auth, Realtime, Storage)

## 1. Architecture assessment (starting point)

The P0–P1 codebase already keeps authorization in Postgres: RLS, `SECURITY DEFINER` RPCs, and integrity triggers that force `created_by` and derive `workspace_id`. The P02–P03 work extends that pattern instead of adding new infrastructure:

- **No duplicate entities.** The existing `activity_log` table already holds the actor, workspace, project, entity, action, metadata and timestamp. It is reused and extended with new event types instead of creating `activity_logs`.
- **`tasks` is reused.** It gains a `source_message_id` column pointing at the message a task was created from.
- **Writes stay server-side.** Chat, notification and channel writes go through Server Actions validated with Zod, and the database checks them again (RLS, column grants, triggers).
- **Live updates use Supabase Realtime `postgres_changes`.** Each subscription is narrowly scoped and is removed when its component unmounts.
- **Reminders run on the server.** A database function generates them, triggered by Supabase Cron or a secret-protected endpoint. Nothing depends on a browser tab being open.

Integration issues found during the work and fixed:

1. **Realtime auth race (would have affected real Supabase).** The notification subscription started before the browser client had loaded the session, so it joined as **anonymous**. RLS then silently drops every event. The new `subscribeAuthed()` helper sets the user's token before joining and is now used by all four subscriptions (chat, board, comments, notifications).
2. **Ordering of messages written in one transaction.** These shared the same `now()` timestamp, so their order was arbitrary and paging could skip some. Messages are now stamped with `clock_timestamp()`.
3. **Mention caret jump.** After choosing a mention with Enter, the next typed character could land at the end of the text. The caret is now restored in a layout effect.
4. **Channel guard was too strict.** System-created channels (`#general`, project channels) were being treated like client inserts. The guard now distinguishes client writes by database role.

## 2. What was built

### P02 — Team communication

| Requirement | Status |
|---|---|
| Workspace channels: `#general` (default) + `#announcements`, create/rename/describe/delete (owner/admin), details panel with access & members | ✅ |
| Project channels created automatically on project creation (`project_id` set), backfilled for existing projects | ✅ |
| Realtime messaging: send, receive live, avatar/name/time, edit (with "edited" marker), soft-delete, multiline, grouping, day separators, own-message styling, optimistic send with retry/discard, reconnect banner + catch-up, 40-per-page "load older", scroll-to-newest + "N new messages" pill | ✅ |
| Replies: `reply_to_id`, quoted preview, click to jump & highlight; deleted originals render a placeholder (no broken references) | ✅ |
| @Mentions: suggestions + keyboard selection, structured storage (`message_mentions`), distinct rendering (yours highlighted), notification to the mentioned user, members-only | ✅ (also in task comments) |
| Convert message → task: prefilled editable form, project required for workspace channels, `tasks.source_message_id`, task chip on the message, opens the task | ✅ |
| Message search (workspace or current channel), sender/date/channel, opens channel at the message | ✅ |
| Layout: channel list + chat; optional details panel as a sheet (no crowded 3 columns); mobile: compact channel switcher, one panel, composer always reachable | ✅ |

### P03 — Dashboard & notifications

| Requirement | Status |
|---|---|
| Workspace overview: greeting + date + nudge, active projects, total/completed/in-progress/overdue (one compact "pulse" strip, not many cards), upcoming deadlines (competition + milestones), recent activity, team members | ✅ |
| Project overview: name/category/organizer/deadlines/status (existing), completion %, task distribution, upcoming milestones, overdue tasks, recent discussion, recent activity | ✅ |
| My Tasks: Due today / Upcoming / Overdue / In progress / Completed; filters by project, status, priority; sort by deadline; search | ✅ |
| Activity feed from real events with avatars and filters (All / Projects / Tasks / Members / Discussion + project); workspace-isolated | ✅ |
| Notifications: 8 required types (+ `TASK_DEADLINE_APPROACHING`), bell, unread count (live), dropdown, notification center, mark read / mark all, deep links, dedup key, recipient-only access | ✅ |
| Deadline reminders: 24h window, idempotent, skips done tasks / closed projects, members only; Supabase Cron SQL + secret-protected endpoint + `vercel.json` | ✅ (scheduler must be switched on, see §6) |
| Navigation: Main / Collaboration (Team Chat, Activity) / Workspace; bell; profile menu; workspace switcher | ✅ (bell sits in the sidebar header on desktop, top bar on mobile) |

## 3. Database changes

**Migration 4 — `20261203000004_team_communication.sql`** (additive)

- New tables, all with foreign keys, indexes and RLS:
  - `channels`: unique `(workspace_id, name)`; `project_id` unique and nullable
  - `messages`: `workspace_id` derived from the channel; `reply_to_id` uses `on delete set null`; trigram index on `body` for search
  - `message_mentions`: unique `(message_id, mentioned_user_id)`
- `tasks.source_message_id → messages.id` (`on delete set null`), validated by a trigger (same workspace, live message, immutable after creation).
- Triggers:
  - create default channels and project channels
  - guard messages: sender forced to caller, structure immutable, reply must be in the same channel, soft delete, edit marker
  - validate mentions (members only, sender only)
- RPCs: `send_message`, `edit_message` (`SECURITY INVOKER`, so RLS applies).
- Column grants: clients can only insert `(channel_id, body, reply_to_id)` and only update `(body, deleted_at)`.

**Migration 5 — `20261203000005_notifications_activity.sql`** (additive)

- `notifications`: unique `(recipient_id, deduplication_key)`. RLS limits reads, `read_at` updates and deletes to the recipient; clients can't insert.
- `notify()` is the single writer. It never notifies the actor and never notifies non-members (except invitations).
- Notification triggers for task assignment, status changes, comments, comment mentions (new `task_comments.mentioned_user_ids`), message mentions, and invitations (`create_workspace_invite` re-defined with the same signature).
- New activity events, written by triggers:
  - Tasks: deadline/priority changes, created from a message
  - Projects: deadline changes
  - Milestones: updates
  - Members: invited, role changed, removed, left
  - Chat: channel created, message posted (throttled to 1 per user per channel per 15 min)
- `generate_deadline_reminders()` (idempotent) and `run_scheduled_reminders(secret)`, with the secret hash in the unexposed `private` schema.
- Realtime publication: `messages`, `channels`, `notifications`.

**Upgrade check:** applying 4–5 on a database with existing P0–P1 data (including two projects with the same name) kept all rows and backfilled `#general`, `#announcements`, `gemastik-xix` and `gemastik-xix-2`.

## 4. Testing report

### 4.1 Static checks & unit tests (code-level)

| Check | Result |
|---|---|
| `npx tsc --noEmit` (strict) | ✅ pass |
| `npm run lint` (ESLint, next + TS) | ✅ 0 errors, 0 warnings |
| `npm run build` | ✅ pass, 25 routes (incl. `/api/cron/deadline-reminders`) + middleware |
| `npm test` (Vitest) | ✅ 11/11: progress, timezone dates, ordering, sorting, mention helpers |

### 4.2 Database security tests: real PostgreSQL 16 (`npm run test:db`) ✅ 36/36

These run against a local throwaway PostgreSQL with Supabase stand-ins for `auth`, `storage` and roles. Every query runs as `authenticated`/`anon` with JWT claims, as PostgREST does. The 13 new P02–P03 tests cover:

- **Channels:** only owners/admins manage them; `#general` and project channels can't be renamed or deleted; outsiders can't see them.
- **Messages:** sender impersonation is rejected; outsiders and anon can't read or write; empty bodies are rejected.
- **Replies:** cross-channel and cross-workspace replies are rejected, as are replies to deleted messages.
- **Mentions:** outsiders can't be mentioned; one notification per mention, even after an edit; self-mentions don't notify; mentions can't be forged on another user's message.
- **Edit and delete:** only your own messages; admins can moderate; a soft delete keeps the row and blanks the body; hard deletes and `sender_id` changes are blocked.
- **Message → task:** the project must be in the message's workspace; `source_message_id` is immutable; the assignment notification fires.
- **Notifications:**
  - Each event type fires correctly: status changes, comments, mentions in comments.
  - Recipients only, and no inserts, forged `notify()` calls, recipient changes or marking others' notifications as read.
  - Mark-all works.
- **Invitations:** an email invite notifies an existing account with a working link.
- **Reminders:**
  - Run 1 creates them and run 2 creates **0** (idempotent); done tasks are skipped and only members are notified.
  - `generate_deadline_reminders` can't be called by users; `run_scheduled_reminders` rejects missing or wrong secrets; the `private` schema is unreadable.
- **Activity and membership:** new event types are recorded and throttled, with no cross-workspace reads; a removed member loses chat access immediately.
- **Workspace delete:** chat, notifications and activity are removed by cascade.

The 23 P0–P1 tests still pass (regression).

### 4.3 Browser end-to-end tests (Playwright + Chrome): 58 checks ✅

| Suite | Checks | Result |
|---|---|---|
| P0–P1 flow 1: register → onboarding → project → tasks → drag & drop → progress → task edits → comments → milestones → project edit | 14 | ✅ |
| P0–P1 flow 2: invite join, member/admin permissions, outsider 404s, role change, revoke invite, My Tasks, responsive, logout/login | 15 | ✅ |
| P0–P1 flow 3: mobile nav, task sheet, sidebar collapse | 1 | ✅ |
| **P02–P03 flow** (two simultaneous accounts + an outsider) | 28 | ✅ |

The P02–P03 flow covers:

- **Channels:** default and project channels listed; admin creates a channel.
- **Messaging, with two live accounts:**
  - A message reaches the second account **without a reload** and is persisted.
  - Multiline text keeps its line breaks.
  - A reply with an @mention, chosen by keyboard, shows its preview and highlight.
  - The mention notification updates the bell live.
  - Clicking the reply preview highlights the original.
  - Edits and deletes appear live for the other user.
  - There's no edit option on someone else's message.
- **Message → task:**
  - Workspace-channel messages require choosing a project.
  - The task is created with `source_message_id`.
  - The chip on the message opens the board with the task.
- **Notifications:**
  - An assignment notification arrives live and the unread count goes up.
  - Clicking it marks it read and navigates to the task.
  - Mark-all-read persists.
- **Cron endpoint:** returns 401 without a secret and with a wrong one. With the correct secret, run 1 created reminders and run 2 created 0. The assignee sees "Task due today".
- **Search:** results show sender, channel and date, and jump to the message.
- **Pagination:** 65 messages load as 40, then "load older" brings in the rest, in chronological order.
- **Activity filters:** Discussion and Members.
- **Dashboards:**
  - The overview pulse numbers equal the database counts.
  - The project overview shows distribution and discussion.
  - My Tasks shows "Due today" and the project/priority filters work.
- **Isolation:** an outsider gets 404 on another workspace's chat and activity.
- **Mobile at 390 px:**
  - Chat: no horizontal overflow, composer in view, channel switcher works.
  - Overview, My Tasks, Activity and Notifications: no horizontal overflow.

Browser console errors during the P02–P03 run: **none**.

### 4.4 ⚠️ What this testing is, and is not

There were no Supabase credentials, and the sandbox can't download Supabase's servers. So:

- The browser tests ran against a **test-only shim** (not included in the ZIP). It implements the subset of Supabase **Auth**, **PostgREST** and **Realtime** (Phoenix `postgres_changes` protocol) that this app uses. Every query and every realtime event check runs on the **real migrated PostgreSQL as the `authenticated` role**, so RLS, triggers, RPCs and notification logic were exercised for real.
- **Not tested against live Supabase infrastructure:**
  - Supabase's actual Realtime server: the protocol was emulated, and the client code follows the documented API.
  - Supabase Cron/`pg_cron` scheduling itself: the function it calls was tested.
  - Email delivery.
  - The migrations on Supabase's own Postgres. They only use standard Supabase objects (`auth.uid()`, `extensions.pg_trgm`, `extensions.pgcrypto`, `supabase_realtime`, `storage.*`).
- **No claim is made** that realtime or RLS integration tests ran against a live Supabase project.

**Recommended first check after connecting:** follow `SUPABASE_SETUP.md` §7 with two browsers.

## 5. Commands

```bash
npm install
cp .env.example .env.local        # Supabase URL + anon key (+ CRON_SECRET only for option B)
# run supabase/migrations/*.sql in order (or only 4 & 5 if 1–3 are already applied)
# switch on reminders: supabase/cron/deadline_reminders.sql (option A or B)
npm run dev
npm run lint && npm run typecheck && npm test && npm run build
npm run test:db                   # needs local PostgreSQL server binaries
```

## 6. Needs manual Supabase configuration

| Item | Where |
|---|---|
| Run migrations 4 & 5 | SQL editor or `supabase db push` |
| Realtime switched on for the project; publication contains the 6 tables (done by the migrations) | Project Settings → Realtime / Database → Publications |
| Deadline reminder scheduler (Supabase Cron **or** Vercel Cron + `CRON_SECRET` + hash) | `SUPABASE_SETUP.md` §6b |
| Auth redirect URLs / email templates (unchanged from P0–P1) | `SUPABASE_SETUP.md` §4 |

## 7. Known issues & limitations

- **No unread counts per channel** (beyond mentions in the bell), and no typing indicators or presence. Both were left out to keep realtime traffic low.
- **The Realtime fallback is catch-up on reconnect.** If the socket stays down, the banner shows "Reconnecting" and messages appear on the next successful connection or page load.
- **The notification bell counts unread items across all of a user's workspaces**; each item links into its own workspace.
- **Search is substring search** (trigram-indexed `ILIKE`), not ranked full-text or semantic search, as the brief specified.
- **Edits keep no history.** The "edited" marker and time show, but not earlier versions.
- **Admins can delete (moderate) others' messages but not edit them.**
- **Task reminders use the due date** (date-only) in `NEXT_PUBLIC_APP_TIMEZONE`, firing for tasks due today or tomorrow. Competition deadlines use the exact timestamp (< 24h).
- **Message activity is throttled** to one "posted in #channel" entry per user per channel per 15 minutes, to keep the feed readable.
- **Carried over from P0–P1:** no dark mode, link-based invites (an invitation now also notifies an existing account in-app), and one app-wide timezone.
