# Implementation & Testing Report — P05 (Resource & Submission Center)

**Date:** 3 Dec 2026 · Builds on P0–P1 and P02–P03 (reports in `docs/`) · Stack unchanged: Next.js 15 · React 19 · TypeScript strict · Tailwind 4 · shadcn/ui-style · Supabase (Postgres, Auth, Realtime, **Storage**)

> **Note on P04:** the brief mentions P0–P04 and an "AI Assistant, if already implemented". This codebase contains P0–P1 and P02–P03 only; there is no P04 module, so there was nothing to regression-test for it. P04 was not built, because the brief asks for P05 only.

## 1. Approach (inspection → reuse)

- **One resource model.** Project library files, external links, **task attachments** and **deliverable attachments** all live in one table (`project_resources`, with optional `task_id` / `deliverable_id`) and use one upload pipeline. No separate attachments table and no duplicated storage logic.
- **Upload flow, with no service-role key:**
  1. **Prepare.** The server validates type, size and project membership, then issues a short-lived **signed upload URL** for `<workspace>/<project>/<random>/<file>`.
  2. **Upload.** The browser uploads straight to the private bucket over XHR, which gives real progress and cancel.
  3. **Register.** The server inserts the row. A database trigger then verifies the stored object: it exists, sits in the project folder, was uploaded by the caller, and is within the allowed size and type. Size and type are read from Storage's metadata, not from the client. Rejected or cancelled uploads are deleted.
- **Existing patterns reused:**
  - `activity_log` for the new events
  - the existing members, role helpers and RLS style
  - project tabs and the design-system components
  - the P03 overview, which now links to the calendar
- **Templates are typed configuration** (`src/lib/templates.ts`), not database rows. A project and its customised plan are created atomically by one `SECURITY INVOKER` RPC, so RLS still applies.

## 2. P05 features: status

| Requirement | Status |
|---|---|
| Resource Hub | ✅ |
| ↳ Upload (multi-file, drag & drop, progress, cancel), download, preview (images and PDF), rename, delete with permissions | ✅ |
| ↳ Search, category filter, sort by date or name; uploader and timestamp shown | ✅ |
| ↳ Allowed types PDF, DOCX, XLSX, PPTX, PNG, JPG/JPEG, ZIP; 25 MB limit | ✅ |
| ↳ Private bucket, server-side validation, signed URLs, workspace isolation, deletion permissions | ✅ |
| Task attachments: upload, show name and type, download, remove with permission, show uploader and time | ✅ (inside the task sheet) |
| External links: title, URL, description, category, creator, date; only `http(s)` accepted | ✅ |
| Deliverables | ✅ |
| ↳ Create, edit, delete; responsible member, deadline, description | ✅ |
| ↳ Files and links attached, reviewer notes | ✅ |
| ↳ The 5 statuses; explicit, admin-only submission confirmation | ✅ |
| Submission Center | ✅ |
| ↳ Counts per status, overdue, upcoming deadlines | ✅ |
| ↳ Readiness = (approved + submitted) / total × 100, with zero deliverables handled | ✅ |
| ↳ Ready / incomplete / responsible / needs-review views and a visual checklist | ✅ |
| Calendar | ✅ |
| ↳ Month and agenda views, month navigation, filters by project and event type | ✅ |
| ↳ Event details and navigation to the related item | ✅ |
| ↳ Sources: tasks, milestones, registration and submission deadlines, deliverables (no copied records) | ✅ |
| Templates | ✅ |
| ↳ 5 templates, each with stages (as milestones), tasks and deliverables | ✅ |
| ↳ Customisable before creation: untick, rename, add items, set priority | ✅ |
| Project navigation: Overview · Task Board · Discussion · Milestones · Resources · Deliverables · Submission Center · Calendar | ✅ (no sidebar clutter; workspace calendar is linked from the Overview) |

**Incomplete features:** none from the P05 brief. See §6 for deliberate scope decisions.

## 3. Database changes: `20261205000006_resources_deliverables.sql` (additive)

- **Enums:** `resource_kind`, `resource_category` (8 categories), `deliverable_status` (5 statuses).
- **`project_resources` table**
  - Fields:
    - `workspace_id`, derived from the project
    - `project_id`
    - optional `task_id` / `deliverable_id`, with cascade
    - `kind`, `category`, `title`, `description`
    - `file_name`, unique `storage_path`, `mime_type`, `size_bytes`
    - `external_url`
    - `created_by` and timestamps
  - CHECK constraints:
    - a file has a storage path, a link has a URL (never both)
    - at most one parent (task or deliverable)
    - `http(s)` URL pattern, size ≤ 25 MB
  - Indexes: by project, task, deliverable, and a trigram index on title.
- **`project_deliverables` table**
  - Fields:
    - `workspace_id` (derived), `project_id`
    - `title`, `description`, `assignee_id`, `status`, `due_at` (timestamptz), `position`
    - `reviewer_notes`, `reviewed_by/at`, `submitted_by/at`
    - `created_by` and timestamps
  - Indexes on project, workspace + due date, and assignee.
- **Triggers:**
  - `deliverables_guard`:
    - The assignee must be a workspace member.
    - Only owners/admins can approve, write reviewer notes, or move anything into or out of approved/submitted.
    - `submitted` can only be set through `confirm_deliverable_submission()`.
    - Reviewer and submitter, with timestamps, are recorded automatically.
  - `resources_guard`:
    - Parents must belong to the same project.
    - Registered files are verified against `storage.objects`: path, owner, real size, type and extension.
    - Fields other than title, description and category are immutable.
  - Activity events: `deliverable.created`, `deliverable.status_changed`, `deliverable.submitted`, `resource.uploaded`, `resource.link_added`.
- **RPCs:** `confirm_deliverable_submission(id)` and `create_project_with_plan(workspace, project, milestones, deliverables, tasks)`. Both are `SECURITY INVOKER` with size caps, and the second is atomic.
- **RLS and grants:**
  - Members read.
  - Resources: any member adds; the uploader or an owner/admin edits or deletes.
  - Deliverables: any member creates; owners/admins, the creator or the assignee edit; owners/admins or the creator delete.
  - Column-level insert/update grants prevent changing derived or audit fields.
- **Storage:** private bucket `project-files` (25 MB, MIME allow-list). Policies: members read; members upload only into a project folder of their own workspace; the uploader or an owner/admin deletes; no update policy.
- **Upgrade check:** applying migration 6 to a database with P0–P03 data kept every row.

## 4. Storage configuration requirements

- Run migration 6. It creates the bucket, its limits and its policies; no Dashboard clicks are needed.
- Keep the project's global Storage upload limit **≥ 25 MB** (Storage → Settings).
- **No new environment variables.** No service-role key is used anywhere.

## 5. Tests performed

### 5.1 Static checks, build and unit tests (code-level)

| Check | Result |
|---|---|
| `npx tsc --noEmit` (strict) | ✅ pass |
| `npm run lint` | ✅ 0 errors, 0 warnings |
| `npm run build` | ✅ pass: 31 routes (new: resources, deliverables, submission, project calendar, discussion, workspace calendar) + middleware |
| `npm test` (Vitest) | ✅ **22/22**: readiness formula (incl. zero deliverables), overdue rules, file-type/size/MIME validation, safe file names, the 5 templates, suggestions, date shifting, calendar grid and month navigation, plus the earlier P0–P03 unit tests |

### 5.2 Database security tests: real PostgreSQL 16 (`npm run test:db`) ✅ **46/46**

The 10 new P05 tests cover:

- **Bucket:** private, 25 MB, MIME allow-list.
- **Storage policies:** outsiders can't upload into or read a workspace; an object in the wrong project folder is rejected; deletes only by the uploader or an owner/admin.
- **File registration** is verified against Storage:
  - Size comes from Storage, not the client.
  - Registering someone else's upload is rejected.
  - Missing objects, disallowed types (HTML), wrong extensions and oversized files (> 25 MB) are rejected.
- **Links:** `javascript:`, `ftp:`, `data:` and malformed URLs are rejected.
- **Permissions:** outsiders are blind; rename and delete only by the uploader or an owner/admin; URLs are immutable.
- **Task attachments:** the task must be in the same project; attachments cascade with the task.
- **Deliverables:**
  - Clients can't create pre-approved items.
  - The assignee must be a member.
  - The assignee can request review but can't approve or write reviewer notes.
  - The owner approves, and **approval leaves `submitted_at` null**.
- **Submission:**
  - Direct `status = 'submitted'` is rejected.
  - A member's confirm call is rejected; the owner's succeeds and records who and when.
  - Reopening by a member is rejected.
  - Activity is logged.
- **Templates RPC:** members can't use it; the owner creates 2 milestones, 2 deliverables, 2 tasks and the project channel; a bad item rolls the whole project back (atomic).

All 36 earlier P0–P03 tests still pass.

### 5.3 Browser end-to-end (Playwright + Chrome) ✅ **87 checks, 0 console errors**

| Suite | Checks |
|---|---|
| P0–P1 flow 1 (auth, onboarding, tasks, drag & drop, progress, comments, milestones, project edit) | 14 ✅ |
| P0–P1 flow 2 (invites, roles, isolation, member management, My Tasks, responsive, login/logout) | 15 ✅ |
| P0–P1 flow 3 (mobile nav, sidebar) | 1 ✅ |
| P02–P03 (two live users: channels, realtime chat, replies, mentions, edit/delete, message → task, notifications, cron endpoint, search, pagination, activity, dashboards, isolation, mobile chat) | 28 ✅ |
| **P05** | **29 ✅** |

All suites were re-run in order on one fresh database against the final P05 build.

The P05 suite covers:

- **Template creation:** Business Plan template, customised (one task unticked, one deliverable renamed, one added). The database then held exactly 6 milestones, 7 deliverables and 11 tasks, with the "Final submission" milestone dated on the deadline.
- **Uploads:** two files uploaded with progress, and an `.exe` rejected. The row and private object exist, with size and type taken from Storage.
- **Preview:** image rendered (natural width checked) and PDF opened in the viewer.
- **Download:** the signed-URL download returns the original bytes and file name.
- **Rename and re-categorise.**
- **Links:**
  - A `javascript:` link is rejected.
  - An https link is saved and opens with `noopener`.
  - An empty title falls back to the hostname.
- **Hub controls:** filter, search and sort work.
- **Delete:** removes the row **and the stored object**.
- **Task attachment:**
  - An XLSX is uploaded inside the task sheet, linked to the task, and shows its type and uploader.
  - It downloads, appears under "Task files" in the Hub, and can be removed.
- **Readiness:** 0 / 7 at the start.
- **Deliverable workflow:**
  - Responsible member and deadline set; the database holds 21:00 in Asia/Jakarta.
  - Start → review → reviewer notes → approve. The database confirms **approved without `submitted_at`**.
  - A link and a file are attached.
  - Explicit **Confirm submission** dialog, recording who and when.
  - Quick status change from the list; custom deliverable added.
- **Submission Center:** 2/8 = 25 % matches the database; checklist states are correct; confirming from the checklist updates the tracker; overdue is counted; a project with zero deliverables shows an empty state.
- **Calendar:**
  - January shows the competition submission deadline, deliverable deadlines and milestones.
  - Type filter works; event details show local time (21:00); Open goes to the deliverable.
  - Agenda count matches the database; the project filter works; project calendar tab and month navigation work.
- **Isolation:** an outsider gets 404 on all four P05 pages and the workspace calendar.
- **Mobile (390 px):** no horizontal overflow on Resources, Deliverables, Submission Center and Calendar.

**Bugs found by these tests and fixed:**

1. **The two P05 guard triggers were `SECURITY DEFINER`.** Inside them, `current_user` was the function owner, so client-side restrictions never applied. Found by the database tests; the triggers are now invoker-rights.
2. **Background refresh wiped in-progress edits.** After a status change, the page refresh re-synced the deliverable sheet and erased reviewer notes being typed. Unsaved edits are now preserved, and saved forms re-sync.
3. **Link titles got the hostname glued on.** The dialog pre-filled the title with the hostname, so typing a title produced "docs.google.comPitch deck…". The hostname is now only a placeholder and the fallback when the title is left empty.
4. **Orphaned files.** Deleting a task, a deliverable or a whole project would have left stored files behind. Those actions now remove the files too.

### 5.4 ⚠️ What requires a live Supabase project (not executed here)

There were no credentials, and Supabase's servers can't be installed in this sandbox. The browser tests ran against a **test-only shim** (not included in the ZIP). It emulates the Supabase Auth, PostgREST, Realtime and **Storage** endpoints this app uses:

- Every database call and every storage permission check runs on the **real migrated PostgreSQL**, as the user's role and against the real `storage.objects` RLS policies.
- Files are written to local disk.
- Bucket size and type limits are enforced as Supabase does.

**Please run these once against your project:**

- Upload, preview and download through the **real Supabase Storage API**: signed upload URLs, signed download URLs, `Content-Disposition` on downloads, and the 25 MB / MIME limits enforced by Storage itself.
- PDF preview inside the in-app viewer, served from Supabase's domain.
- The migration on Supabase's own Postgres. It only uses standard objects: `storage.buckets/objects` with `owner_id`, `metadata`, and the `pg_trgm` extension.

## 6. Known limitations

### P06 updates

- Global search is workspace-scoped and uses the signed-in Supabase client/RLS for projects, tasks, channels, messages, resources, deliverables and milestones. Each group currently returns at most five matching rows.
- Account settings now persist theme and in-app notification preferences. Email notifications are not configured or claimed.
- Apply migration `20261206000007_p06_preferences.sql` after the six existing migrations before deploying this P06 build. The SQL migration is additive and preserves existing profile data.
- The account theme follows the saved preference and updates immediately. Individual third-party browser surfaces may retain their native appearance.
- P06 E2E and live-Supabase verification must be recorded after this build; prior P05 browser results are historical and do not verify P06.

- **No in-app preview for DOCX, XLSX, PPTX or ZIP**; those download instead. Browsers can't render Office files without a third-party viewer, which would mean sending private files elsewhere.
- **File content isn't scanned** (no antivirus or magic-number sniffing). Type checks use the extension, the declared MIME type and Storage's metadata.
- **Files are immutable.** Replace a file by uploading a new one and deleting the old.
- **If the network drops between "file deleted from the list" and "file deleted from Storage"**, the stored file can be left orphaned. The error is logged; there's no background cleanup job yet.
- **Deleting a whole workspace** removes all database rows, but the stored project files have no workspace-level cleanup yet. Delete projects first if storage space matters.
- **Template dates are only computed when a submission deadline is set.** Each date can be edited afterwards on its milestone, task or deliverable page, but not inside the template editor.
- **Deliverable deadlines aren't yet part of deadline-reminder notifications** (the P03 reminders cover tasks, milestones and competition deadlines).
- **The calendar is read-only** (no drag to reschedule) and uses the app-wide timezone (`NEXT_PUBLIC_APP_TIMEZONE`).
- **Carried over:** no dark mode; one app-wide timezone.

## 7. Local setup

```bash
npm install
cp .env.example .env.local          # Supabase URL + anon key (no new variables in P05)
# Run supabase/migrations/*.sql in order (upgrading from P02–P03: only 20261205000006_*)
npm run dev
npm run lint && npm run typecheck && npm test && npm run build
npm run test:db                     # needs local PostgreSQL server binaries
```

Then follow `SUPABASE_SETUP.md` §6 (Storage) and §7 (try it).
