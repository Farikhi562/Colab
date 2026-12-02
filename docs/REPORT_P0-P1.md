# Implementation Report — P0 + P1

**Date:** 2 Dec 2026 · **Stack:** Next.js 15.5 · React 19 · TypeScript 5.9 (strict) · Tailwind CSS 4 · shadcn/ui-style (Radix) · Supabase (Postgres, Auth, Realtime, Storage) · dnd-kit · React Hook Form + Zod 4

Built from scratch; there was no existing codebase.

## 1. Architecture

- **Data access:** Server Components read through `src/lib/data/*` with the user's session, so RLS scopes every query. Mutations are Server Actions (`src/features/*/actions.ts`): Zod validation, then a Supabase call, then `revalidatePath`. The browser client is used only for realtime subscriptions, comment loading, and avatar upload, and all of those are RLS-protected.
- **Authorization lives in Postgres.** RLS sits on every table. Privileged operations go through `SECURITY DEFINER` RPCs with explicit role checks. Integrity triggers force `created_by`/`author_id`, derive `tasks.workspace_id`, and validate assignees. The UI hides controls by role for UX only.
- **Routing:** `/w/[workspaceId]/…` puts the workspace in the URL, so links are shareable and access is checked per request. `/dashboard` sends the user to their last-used workspace (cookie) or to onboarding.
- **Session:** `middleware.ts` refreshes the auth cookie and guards routes. The server verifies identity with `getClaims()`.

## 2. Features implemented

All P0 and P1 items in the brief are implemented. The full matrix is in the README. Additional items:

- Forgot/reset password, ownership transfer, leave/delete workspace, invite revocation, email-restricted single-use invites
- Activity log (trigger-generated) shown on the dashboard and project overview
- Realtime board and comment sync
- Avatar upload to Supabase Storage
- Board search/filters, collapsible sidebar (persisted), mobile drawer
- "Create & add another" for tasks, milestone suggestions and reordering, type-to-confirm for destructive deletes

## 3. Database changes

Three migrations in `supabase/migrations/`:

- **Tables:** `profiles`, `workspaces`, `workspace_members`, `workspace_invites`, `projects`, `project_milestones`, `tasks`, `task_comments`, `activity_log`
- **Keys and timestamps:** UUID primary keys, foreign keys with appropriate `cascade`/`set null`, and `created_at`/`updated_at` on every mutable table
- **Constraints:**
  - CHECK constraints on lengths, colors and deadline order
  - `unique(workspace_id, user_id)` against duplicate membership
  - Partial unique index allowing one owner per workspace
  - Unique invite `token_hash`
- **Enums:** `workspace_role`, `project_status`, `milestone_status`, `task_status`, `task_priority`
- **Indexes:** on every foreign key and every hot query path (board order, assignee, activity feed)
- **RPCs:**
  - `create_workspace`
  - `create_workspace_invite`, `get_invite_preview`, `accept_workspace_invite`, `revoke_workspace_invite`
  - `update_member_role`, `transfer_workspace_ownership`, `remove_workspace_member`
- **Other:**
  - Realtime publication entries for tasks, comments and milestones
  - `avatars` storage bucket with owner-folder policies

## 4. Verification

| Check | Result | How |
|---|---|---|
| Type check (`tsc --noEmit`, strict + `noUncheckedIndexedAccess`) | ✅ Pass | |
| Lint (`eslint`, next/core-web-vitals + TS) | ✅ Pass, 0 warnings | |
| Production build (`next build`) | ✅ Pass | 19 routes + middleware |
| Unit tests (Vitest) | ✅ 9/9 | Progress calculation (incl. zero tasks), timezone-aware "today"/overdue, datetime-local ↔ ISO, fractional positions, task sorting |
| **Database security tests** (`npm run test:db`) | ✅ **23/23** | Real PostgreSQL 16 with all migrations. Queries run as `authenticated`/`anon` with JWT claims, as PostgREST does. Covers: outsider isolation, anon denied, invite token secrecy/expiry/revocation/email restriction/single-use/duplicates, role rules (member/admin/owner), forced `created_by`, derived `workspace_id`, cross-workspace assignee rejection, immutable project/workspace, comment author forcing, member removal unassigning tasks, ownership transfer, profile email immutability, trigger-only activity log, storage folder policy, cascade delete. |
| **Browser end-to-end** (Playwright + Chrome) | ✅ 30 scenarios | See note below |

**Browser E2E scenarios that passed:**

- Register (with validation), then onboarding: create workspace, generate invite, create first project
- Create 4 tasks
- Drag & drop To Do → In Progress → Done, persisted after reload
- Progress recalculated (25% → 50%)
- Edit priority, deadline and assignee; add a comment; all persisted
- Create and complete milestones
- Edit project, including deadline-order validation
- Second user registers through the invite link and joins as Member
- Member sees no project creation, gets view-only cards on others' tasks, can still comment, and can create/move own tasks
- Outsider from another workspace gets **404** on the workspace, project, board and members pages
- Owner promotes member to Admin; the admin's UI updates
- Revoked invite is rejected
- My Tasks: filters, search, priority sort and quick-complete, persisted
- Logout redirects protected pages to login
- Wrong password shows an error; login then succeeds with redirect
- Sidebar collapse persists across reloads
- **No horizontal page overflow** at 1440, 820 (tablet) and 390 (mobile) on overview, board, My Tasks, project overview and members
- Mobile drawer, task sheet and dialogs checked visually

### ⚠️ What was NOT verified against a live Supabase project

No Supabase credentials were available, and the sandbox can't download Supabase's Auth/PostgREST servers. So:

- The **browser E2E** ran against a test-only HTTP shim (not included in the ZIP). The shim mimics the Supabase Auth + PostgREST endpoints this app uses and executes every query on the **real migrated Postgres as the `authenticated` role**. RLS, triggers and RPCs were therefore exercised for real. Supabase's actual Auth server, PostgREST and Supabase JS edge cases were not.
- **Not exercised at all:**
  - Real confirmation/reset emails
  - **Realtime** live updates (no websocket server in the shim; the code follows the documented `postgres_changes` API)
  - **Avatar upload** to Storage (the bucket policy *was* SQL-tested)
  - Migrations on Supabase's own Postgres. They target standard Supabase objects (`auth.users`, `auth.uid()`, `storage.*`, `extensions.pgcrypto`, `supabase_realtime`), but confirm by running them once.

**Recommended first check after connecting Supabase:** follow `SUPABASE_SETUP.md` §7 with two browsers (register, invite, join, live board update, avatar upload).

## 5. Commands

```bash
npm install
cp .env.example .env.local   # fill Supabase URL + anon key
# run supabase/migrations/*.sql in order (SQL editor or `npx supabase db push`)
npm run dev
npm run build && npm start
npm run lint && npm run typecheck && npm test
npm run test:db              # needs local PostgreSQL server binaries
```

## 6. Known issues & limitations

- **Invites are link-based.** The app generates secure links for you to share; it doesn't send invite emails, because that would need the service-role key or an email provider. Email-restricted invites still enforce the recipient's address.
- **Invite links are shown once** (only the hash is stored). If a link is lost, revoke it and create a new one.
- **Dark mode is not implemented.** Light mode was prioritised as the brief asked. Colors are tokenised in `globals.css`, so adding a dark theme is mostly a token exercise.
- **Notifications are not implemented**, so there's no bell icon, per the "if implemented" note in the brief.
- **One app-wide timezone** (`NEXT_PUBLIC_APP_TIMEZONE`, default Asia/Jakarta) decides "today/overdue". There are no per-user timezones.
- **No generated Supabase types.** Hand-written domain types live in `src/lib/types.ts`. Optional: `npx supabase gen types typescript --project-id <ref> > src/lib/database.types.ts`.
- **Kanban ordering** uses fractional positions. Precision only runs out after many thousands of reorders at the same spot, and there's no automatic rebalance yet.
- **Milestone reordering** uses one update per milestone. That's fine for typical counts (<20).
- **Realtime fallback:** if realtime is unavailable, the board still refreshes after every mutation and page load. Teammates' changes appear on refresh.
- **The draggable card and its "open" button are two tab stops.** That's intentional: one for keyboard drag, one for open.
