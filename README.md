# Kolab — Competition Team Workspace

A collaborative workspace for university competition teams (GEMASTIK, hackathons, business plan, UI/UX, scientific writing…). Teams create a workspace, invite teammates, set up one project per competition, plan milestones, and split the work on a Kanban board.

> _"Every team member knows what to do, when to do it, and how the project is progressing."_

The product name **Kolab** lives in one constant (`APP_NAME` in `src/lib/constants.ts`). Change it there.

---

## Features

### Paket, batas, dan kredit AI

- Antarmuka hanya berbahasa Indonesia. Panduan pengguna ada di `/panduan`.
- Paket **PIJAR** (gratis, default), **RAKIT** dan **ORBIT** (Segera Hadir) didefinisikan di `src/lib/plans.ts`. Tidak ada payment gateway.
- Batas anggota, proyek aktif, penyimpanan, dan kredit AI **ditegakkan oleh database** (migrasi `20261208000008` dan `20261209000009`). Data lama tidak dihapus; ruang kerja yang melebihi batas hanya tidak bisa menambah.
- Paket seumur hidup diberikan admin database lewat `supabase/grant-lifetime.sql`, terikat ke akun Auth dan berlaku untuk ruang kerja yang dimiliki akun itu. Jangan commit email asli.
- 1 permintaan AI berhasil = 1 kredit, dipakai bersama per ruang kerja, periode bulanan Asia/Jakarta.
- **SCOPE** masih teaser.
- Tidak ada environment variable baru.

### AI Companion — personal assistant

Sidebar → **AI Companion**. Works in **Personal** mode (your assigned tasks, deadlines and deliverables in the current workspace) or with one **project** selected.

- Quick actions: plan the day, break down a task, writing (with tone), brainstorm, explain, pitch practice, workload review, decisions. Free-form questions too, in Indonesian or English.
- Context depends on the request; resource **metadata** only (no file contents or links). Competition rules are never assumed: paste the guideline to get specific advice.
- Task suggestions are editable and created only after you approve them, through the same validated action as Mission Control. The assistant cannot send, delete, complete or submit anything.
- Optional preferences (language, style, level, interests, goals) are private, editable and deletable, stored in `account_preferences`.
- Conversation history stays in the browser tab (`sessionStorage`); up to 8 recent messages are sent as context.
- Shares the AI budget with Mission Control (default 10 requests per user per hour, 5-minute cache). No new tables or migrations.

### AI Mission Control — your team's AI chief of staff

Sidebar → **Mission Control**, pick a project, then ask in natural language.

- **Computed from your data (works without AI):** progress, overdue work, critical blockers, workload per member (an estimate from task counts, not a performance measure), 14-day deadlines, deliverable readiness, recent changes.
- **AI (Google Gemini):** answers, risks, top 3 priorities, a 7-day plan and draft tasks, with links to the records used.
- **Nothing changes without approval:** drafts are editable; only the ones you approve are created, through the normal task action. Membership, project, assignee and due date are re-checked on the server.
- **Scope sent per question:** one project only, at most 30 tasks, 15 deliverables, 10 milestones, 10 activities and the latest 20 messages from that project's channels, plus member names (no emails). One request per question, 1,200 output tokens max, 30 s timeout.
- **Cost guard:** 10 AI questions per user per hour and a 5-minute cache for identical questions on unchanged data. Both are kept in memory per server instance, so they are best-effort, not a hard quota. Set limits on the Google side too.
- **Privacy:** requests use `store: false`. On Gemini's **free tier**, Google uses prompts to improve its products; use a paid tier for sensitive team data.
- No database migration is needed.


### P05 — Resource & Submission Center (new)

| Area | What's included |
|---|---|
| **Resource Hub** (project tab *Resources*) | Upload files (drag & drop, multi-file, per-file progress + cancel), preview images and PDFs, download, rename/re-categorise, delete, search, filter by category and source (library / task files / deliverables), sort by date or name, uploader + timestamp. PDF, DOCX, XLSX, PPTX, PNG, JPG/JPEG, ZIP · **max 25 MB** |
| **Secure storage** | Private Supabase Storage bucket `project-files`; files stored under `<workspace>/<project>/…`; uploads go browser → Storage via short-lived **signed upload URLs** issued only after server validation; downloads/previews use **signed URLs** (60 s / 10 min); the database re-verifies every registered file against Storage (exists, inside the project folder, uploaded by the caller, real size ≤ 25 MB, allowed type) |
| **External links** | Title, URL, description, category, creator, date; only `http(s)` URLs accepted (client, server and a database CHECK); open in a new tab with `noopener noreferrer`. Plain link management, no third-party sync |
| **Task attachments** | In the task detail sheet: upload, list (name, type, size, uploader, time), download, remove. Same table and pipeline as the Resource Hub (no duplicated storage logic) |
| **Deliverables** (project tab) | Create/edit/delete, responsible member, deadline, description, files + links, reviewer notes, statuses *Not started → In progress → In review → Approved → Submitted*; category-aware suggestions; fully customisable |
| **Review & submission rules** | Only owners/admins approve, write reviewer notes, or **confirm submission**, which is a separate, explicit action with a confirmation dialog (approval never auto-submits). Who/when is recorded |
| **Submission Center** (project tab) | Readiness = (approved + submitted) / total × 100 (0 % with no deliverables), counts per status, overdue, upcoming deadlines, needs-review list, who's responsible, visual checklist with one-click "Confirm submission" for approved items |
| **Competition Calendar** | Month and agenda views, month navigation, filters by project and event type, event details → open the related task / milestone / deliverable / project. Sources: task due dates, milestones, registration & submission deadlines, deliverable deadlines (no copied records). Workspace-wide at `/w/<id>/calendar` (linked from the Overview) and per project (tab *Calendar*) |
| **Project templates** | Business Plan, UI/UX, Hackathon, Scientific Writing, General. "New project" → pick a template (or blank) → details → **customise** stages/milestones, tasks (with priority) and deliverables before anything is created. Dates are counted back from the submission deadline. Created atomically by one RPC |
| **Project navigation** | Overview · Task Board · Discussion (project channel) · Milestones · Resources · Deliverables · Submission Center · Calendar. No new sidebar items |

### P02 + P03 — Team communication, dashboards & notifications (new)

| Area | What's included |
|---|---|
| **Channels** | `#general` (default, permanent) + `#announcements` per workspace; one **project channel per project**, created automatically; owners/admins create, rename, describe and delete custom channels; channel details panel |
| **Realtime chat** | Messages persisted in Postgres and delivered live through Supabase Realtime (channel-scoped subscription); optimistic send with retry/discard on failure; edit (with "edited" marker) and soft-delete of own messages (admins can moderate); multiline; grouping and day separators; 40-message pages with "load older"; reconnect banner + catch-up after reconnecting |
| **Replies** | Reply to any message, quoted preview, click to jump & highlight; deleted originals show "Original message was deleted" (no broken references) |
| **@Mentions** | Suggestions while typing `@`, keyboard navigation; stored as structured rows (`message_mentions`), rendered from stored ids, never from free text; only workspace members can be mentioned; also available in task comments |
| **Message → Task** | "Create task" on any message opens a prefilled, editable form (title, description with context, assignee, deadline, priority, status). Workspace-channel messages require choosing a project. Creates a real task with `source_message_id`; the message shows a task chip that opens the task |
| **Search** | Workspace-wide or current-channel message search (Ctrl/⌘+Shift+F; Ctrl/⌘+K opens global search), trigram-indexed; results show sender, channel and date and jump to the message in context |
| **Workspace overview** | Greeting + contextual date + nudge, one compact "workspace pulse" (active projects, total, completed, in progress, overdue, overall %), your focus list, upcoming competition & milestone deadlines, recent activity, team with open-task counts |
| **Project overview** | Adds task distribution (status bar + open-by-priority), overdue tasks, recent discussion from the project channel |
| **My Tasks** | Sections Overdue / Due today / In progress / Upcoming / Completed; filters by status, project and priority; search; sort by deadline/priority/recent |
| **Activity feed** | Dedicated page with All / Projects / Tasks / Members / Discussion filters, project filter, day grouping, pagination, links to the related item |
| **Notifications** | Bell with live unread count, dropdown, full notification center, mark one / all as read, deep links to task / channel message / project / milestone / invitation. Types: `TASK_ASSIGNED`, `TASK_MENTIONED`, `TASK_STATUS_UPDATED`, `TASK_COMMENTED`, `MESSAGE_MENTIONED`, `PROJECT_DEADLINE_APPROACHING`, `MILESTONE_DEADLINE_APPROACHING`, `WORKSPACE_INVITATION`, plus `TASK_DEADLINE_APPROACHING` |
| **Deadline reminders** | Server-side, idempotent `generate_deadline_reminders()` (tasks due today/tomorrow → assignee; competition deadlines < 24h and milestones due today/tomorrow → members). Run by **Supabase Cron** or the secret-protected `/api/cron/deadline-reminders` endpoint (Vercel Cron) |
| **Navigation** | Main · Competitions · **Collaboration (Team Chat, Activity)** · Workspace; notification bell in the sidebar header (desktop) and top bar (mobile) |

### P0 + P1 — Foundation, projects & tasks

| Area | What's included |
|---|---|
| **Auth** | Register, login, logout, forgot/reset password, email-confirmation callback, session persistence via cookies, protected routes (middleware), friendly error messages |
| **Profile** | Full name, email (read-only), avatar upload (Supabase Storage), member-since date |
| **Workspaces** | Create, edit (name/icon/color/description), view details, switch between workspaces, delete (owner), leave (non-owner) |
| **Invitations** | Secure 48-char tokens (only a SHA-256 hash is stored), expiry (1h–30d), optional email restriction (single-use), revocation, public preview page, duplicate-membership prevention |
| **Roles** | Owner / Admin / Member, enforced in Postgres (RLS + RPCs), plus ownership transfer |
| **Onboarding** | Welcome → create workspace → invite teammates → first competition project |
| **Projects** | Name, competition, category, organizer, description, icon/color, registration & submission deadlines, status (Planning/Active/Submitted/Completed/Archived), created by/date |
| **Project dashboard** | Progress ring, total/completed/in-progress/overdue, deadline countdowns, upcoming tasks & milestones, team workload, project activity |
| **Milestones** | Timeline with create/edit/delete, one-click complete, reordering, suggestions |
| **Kanban** | To Do / In Progress / Done, drag & drop (mouse, touch, keyboard), optimistic updates with rollback, fractional ordering, search & filters, realtime sync between teammates |
| **Tasks** | Title, description, assignee, priority, due date, status, creator, created/updated dates, detail sheet with inline editing, comments (realtime), delete with confirmation |
| **My Tasks** | Tasks assigned to you, sectioned by Overdue / Upcoming / No date / Completed; filter All/To Do/In Progress/Done; search; sort by deadline/priority/recent; quick-complete |
| **Overview** | Greeting, stats, nearest deadlines, active competitions, competition deadlines, recent activity, context-aware Indonesian microcopy |
| **UI** | Light theme with lavender/violet/mint palette, Plus Jakarta Sans, collapsible sidebar, mobile drawer, skeletons, empty states, error states, toasts, reduced-motion support |

## Tech stack

- **Next.js 15** (App Router, Server Components, Server Actions), **React 19**, **TypeScript** (strict)
- **Tailwind CSS v4** + **shadcn/ui**-style components (Radix primitives, in `src/components/ui`)
- **Supabase**: PostgreSQL, Auth, Realtime, Storage, via `@supabase/ssr`
- **@dnd-kit** for drag & drop, **React Hook Form + Zod** for forms and validation
- **Lucide** icons, **sonner** toasts, **date-fns**

## Quick start

```bash
# 1. Install
npm install

# 2. Configure environment
cp .env.example .env.local      # then fill in your Supabase URL + anon key

# 3. Set up the database (see SUPABASE_SETUP.md for details)
#    Run supabase/migrations/*.sql in order in the Supabase SQL editor,
#    or: npx supabase link --project-ref <ref> && npx supabase db push

# 4. Run
npm run dev                     # http://localhost:3000
```

**Full Supabase setup (auth URLs, email templates, realtime, storage) is in [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md).**

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | Your project URL, e.g. `https://abcd.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | The **anon** / **publishable** key. Safe for the browser; RLS protects data. |
| `NEXT_PUBLIC_SITE_URL` | ✅ in prod | Public app URL. Used for invite links and auth email redirects. Default `http://localhost:3000`. |
| `NEXT_PUBLIC_APP_TIMEZONE` | optional | IANA timezone for "today/overdue" logic. Default `Asia/Jakarta`. |
| `CRON_SECRET` | optional | Only if you use the HTTP cron endpoint (Vercel Cron). ≥ 32 random chars; its SHA-256 must also be stored in the database (see `SUPABASE_SETUP.md` §6). Never exposed to the browser. |
| `GEMINI_API_KEY` | optional | Images and PDFs (competition intake) and text fallback. **Server only**, never `NEXT_PUBLIC_`. |
| `GEMINI_MODEL` | optional | Default `gemini-3.5-flash-lite`. |
| `GROQ_API_KEY` | optional | Preferred for text: AI Companion and Mission Control. **Server only**. |
| `GROQ_MODEL` | optional | Default `openai/gpt-oss-120b`. |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | optional | Last text fallback; both required. **Server only**. |
| `AI_RATE_LIMIT_PER_HOUR` | optional | AI requests per user per hour, shared by all AI features. Default `10`. |
| `AI_MAX_OUTPUT_TOKENS` | optional | Output cap per AI answer. Default `1200`, allowed 256–4000. |

The app **never** uses the service-role key. Don't add it.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` | ESLint (next/core-web-vitals + TypeScript) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Unit tests (Vitest): progress, dates/timezone, ordering, sorting |
| `npm run test:db` | **Database security tests**: spins up a throwaway local PostgreSQL (15+), applies Supabase stubs + all 6 migrations, and runs 46 RLS/RPC/permission tests (P0–P1: 23, P02–P03: 13, P05: 10) as the real `authenticated`/`anon` roles. Needs `initdb`/`pg_ctl` on your machine. |

## Project structure

```
src/
  app/                       # Routes (App Router)
    (auth)/                  # login, register, forgot/reset password
    auth/callback/           # email confirmation / recovery handler
    onboarding/              # first-run wizard
    invite/[token]/          # invite preview + accept
    dashboard/               # redirects to last-used workspace
    api/cron/deadline-reminders/  # secret-protected scheduler endpoint
    w/[workspaceId]/         # workspace shell (sidebar layout)
      page.tsx               # Overview dashboard
      chat/[channelId]/      # Team chat
      activity/  notifications/  calendar/
      my-tasks/  projects/  members/  settings/  profile/
      projects/[projectId]/  # tabs: overview, board, discussion, milestones, resources,
                             #       deliverables, submission, calendar
  components/
    ui/                      # shadcn-style primitives (button, dialog, sheet, …)
    app-shell/               # sidebar, workspace switcher, user menu, page header
    brand/  dashboard/
  features/                  # Feature modules: server actions + components
    auth/ workspace/ projects/ milestones/ tasks/ activity/ onboarding/ profile/
    chat/ notifications/ resources/ deliverables/ calendar/
  lib/
    supabase/                # browser, server and middleware clients
    data/                    # server-side queries (RLS-scoped)
    validation/              # Zod schemas shared by client & server
    auth.ts dates.ts progress.ts errors.ts constants.ts types.ts
  middleware.ts              # session refresh + route protection
supabase/
  migrations/                # 7 SQL migrations (P0–P1: 1–3, P02: 4, P03: 5, P05: 6, P06: 7)
  cron/                      # Supabase Cron job / scheduler secret setup
  tests/                     # local Postgres harness + RLS test-suites
```

## Security model (summary)

- **RLS is enabled on every table.** Users only see workspaces they belong to; profiles are visible only to teammates.
- **Privileged writes go through `SECURITY DEFINER` RPCs** with explicit checks: create workspace, create/accept/revoke invites, change roles, remove members, transfer ownership. Clients have no direct INSERT/UPDATE/DELETE on `workspace_members` or `workspace_invites`.
- **Column-level grants**: clients can't read `token_hash`, change profile emails, or change `workspaces.created_by`.
- **Integrity triggers**: `created_by`/`author_id` are forced to the caller; `tasks.workspace_id` is derived from the project (never trusted); assignees must be workspace members; tasks/projects can't be moved across workspaces; removing a member unassigns their tasks.
- **Activity log** is written only by triggers.
- Server Actions re-validate every input with Zod and treat RLS "0 rows affected" as a permission error.
- Auth uses `getClaims()` (JWT verified) on the server, never the unverified `getSession()`.
- **Chat:** messages can only be inserted as the caller (`sender_id` forced by trigger; column grants block spoofing); replies must point to a live message in the same channel; mentions must be workspace members; message → task conversion is checked by the database (`tasks.source_message_id` must belong to the task's workspace).
- **Notifications** are written only by `SECURITY DEFINER` triggers/functions, readable only by their recipient, and clients can only change `read_at`. A `(recipient_id, deduplication_key)` unique constraint makes every event and reminder idempotent.
- **Files** live in a private bucket. Storage policies limit reads to workspace members, uploads to the member's own workspace/project folder, and deletes to the uploader or an owner/admin; objects are never overwritten. Registration is verified by the database against `storage.objects`; downloads use short-lived signed URLs.
- **Deliverables:** assignees must be members; approval, reviewer notes and submission are owner/admin-only and enforced by a trigger; "submitted" can only be set through `confirm_deliverable_submission()`.
- **Realtime** subscriptions are scoped (one chat channel, one project board, one task's comments, the user's own notifications), authenticated before joining (`subscribeAuthed`), and removed on unmount. Realtime enforces RLS on every event.

## Deployment (Vercel)

1. Import the repo, set the environment variables (use your production URL for `NEXT_PUBLIC_SITE_URL`; add `CRON_SECRET` if you use Vercel Cron, which `vercel.json` schedules hourly).
2. In Supabase → Authentication → URL Configuration, add `https://your-domain/auth/callback` to Redirect URLs and set Site URL.
3. Deploy.

## Known limitations

See `IMPLEMENTATION_REPORT.md` (P05, current), `docs/REPORT_P02-P03.md` and `docs/REPORT_P0-P1.md`.
