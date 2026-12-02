# Connecting your Supabase project

Setup takes about 10 minutes. Everything below runs from the Supabase Dashboard; no service-role key is needed.

## 1. Create a project

1. Go to <https://supabase.com/dashboard> → **New project**.
2. Pick a region close to your users (e.g. **Southeast Asia (Singapore)** for Indonesia).
3. Wait for it to finish provisioning.

## 2. Add environment variables

Dashboard → **Project Settings → API** (or the **Connect** button → *App Frameworks → Next.js*):

```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://<your-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key, or publishable key sb_publishable_...>
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_APP_TIMEZONE=Asia/Jakarta
```

## 3. Run the database migrations

The seven files in `supabase/migrations/` must run **in order**. Upgrading? Run only the ones you haven't applied yet: after P0–P1 run **4, 5, 6, 7**; after P02–P03 run **6, 7**; after P05 run **7**. All are additive and keep existing data.

| File | Contents |
|---|---|
| `20261202000001_core_schema.sql` | Enums, 9 tables, constraints, indexes, `updated_at` triggers, profile-on-signup trigger |
| `20261202000002_functions_and_triggers.sql` | Authorization helpers, integrity triggers, activity log triggers, RPCs (workspace, invites, roles) |
| `20261202000003_rls_policies.sql` | RLS policies, table/column/function grants, realtime publication, `avatars` storage bucket + policies |
| `20261203000004_team_communication.sql` | **P02**: `channels`, `messages`, `message_mentions`, `tasks.source_message_id`, `send_message`/`edit_message` RPCs, triggers, RLS, trigram search index, channel backfill |
| `20261205000006_resources_deliverables.sql` | **P05**: private `project-files` bucket + storage policies, `project_resources` (files & links, incl. task/deliverable attachments), `project_deliverables`, `confirm_deliverable_submission()`, `create_project_with_plan()`, RLS, activity triggers |
| `20261206000007_p06_preferences.sql` | **P06**: account theme and notification preferences; notification generation respects each recipient's in-app preferences |
| `20261203000005_notifications_activity.sql` | **P03**: `notifications` (+ RLS), notification triggers, comment mentions, extra activity events, `generate_deadline_reminders()`, `run_scheduled_reminders()` and `private.scheduler_secrets` |

**Option A — SQL Editor (simplest):** Dashboard → **SQL Editor** → New query → paste file 1 → **Run**. Repeat for files 2 and 3.

**Option B — Supabase CLI:**

```bash
npx supabase login
npx supabase link --project-ref <your-ref>
npx supabase db push
```

### Verify

Run this in the SQL editor. Every row should show `rowsecurity = true`:

```sql
select tablename, rowsecurity from pg_tables where schemaname = 'public' order by 1;
select * from storage.buckets where id = 'avatars';
select tablename from pg_publication_tables where pubname = 'supabase_realtime';
-- expect: channels, messages, notifications, project_milestones, task_comments, tasks
select name, project_id is not null as project_channel from public.channels order by 1;
```

## 4. Configure Authentication

Dashboard → **Authentication → URL Configuration**

- **Site URL:** `http://localhost:3000` (your production URL later)
- **Redirect URLs:** add
  - `http://localhost:3000/auth/callback`
  - `https://<your-production-domain>/auth/callback`

Dashboard → **Authentication → Providers → Email**: keep **Email** enabled.

**Confirm email** can be ON or OFF:

- **OFF** (fastest for development): new users are signed in right away and land on onboarding.
- **ON** (recommended for production): users see a "Check your email" screen. The link lands on `/auth/callback`, which signs them in.

### Recommended: make the confirmation link work across devices

The default link uses PKCE, so it only works in the same browser the user signed up in. To make it work everywhere, go to **Authentication → Emails → Templates** and change the links:

**Confirm signup**

```html
<a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email&next=/onboarding">Confirm your email</a>
```

**Reset password**

```html
<a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password">Reset your password</a>
```

`/auth/callback` handles both `?code=` (PKCE) and `?token_hash=` links.

> The built-in Supabase email service is rate-limited (a few emails per hour). For real use, set up custom SMTP under **Project Settings → Authentication → SMTP**.

## 5. Realtime

Migrations 3–5 add `tasks`, `task_comments`, `project_milestones`, `messages`, `channels` and `notifications` to the `supabase_realtime` publication, so nothing else is needed. Realtime respects RLS, so users only receive changes for rows they can read.

If chat, the board or the bell doesn't update live, check **Database → Publications → supabase_realtime** and make sure those six tables are listed. Also make sure Realtime is enabled for the project (**Project Settings → Realtime**).

## 6. Storage

**Avatars (migration 3):** public `avatars` bucket (2 MB; png/jpeg/webp/gif). Users can only write inside `avatars/<their-user-id>/`.

**Project files (migration 6), required for Resources, task attachments and deliverable files:**

- Bucket `project-files` is **private**, `file_size_limit = 25 MB`, allowed MIME types: PDF, DOCX, XLSX, PPTX, PNG, JPEG, ZIP. The migration creates or updates it; there's nothing to click.
- Object paths: `<workspace_id>/<project_id>/<random>/<file name>`.
- Policies on `storage.objects`: members read; members upload only into a project of their workspace; uploader or owner/admin delete; no updates (no overwrites).
- No service-role key is used. Uploads use **signed upload URLs** created with the user's session; downloads use **signed URLs** that expire in 60 s (download) / 10 min (preview).

Verify:

```sql
select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'project-files';
select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'project-files%';
```

If you manage storage limits globally (Dashboard → **Storage → Settings → Upload file size limit**), keep it **≥ 25 MB**; the global limit wins over the bucket limit.

## 6b. Deadline reminders (scheduler) — required for reminder notifications

Reminders are created by `public.generate_deadline_reminders()`. It's idempotent: running it many times never creates duplicates. Pick **one** way to run it hourly. Both options are written out in `supabase/cron/deadline_reminders.sql`.

**Option A — Supabase Cron (recommended, no secrets):**

1. Dashboard → **Integrations → Cron** → enable (installs `pg_cron`).
2. In the SQL editor, run the "OPTION A" part of `supabase/cron/deadline_reminders.sql`, or create a job in the Cron UI with schedule `7 * * * *` and SQL `select public.generate_deadline_reminders(now(), 'Asia/Jakarta');`
3. Check it: `select * from cron.job_run_details order by start_time desc limit 5;`

**Option B — Vercel Cron → `/api/cron/deadline-reminders`:**

1. `openssl rand -hex 32` → set it as `CRON_SECRET` in Vercel.
2. Store its hash in the database (run once, with your secret):
   ```sql
   insert into private.scheduler_secrets (name, secret_hash)
   values ('deadline_reminders', encode(extensions.digest('<your-secret>', 'sha256'), 'hex'))
   on conflict (name) do update set secret_hash = excluded.secret_hash;
   ```
3. `vercel.json` already schedules the endpoint hourly. Vercel sends `Authorization: Bearer $CRON_SECRET`. The route rejects anything else with 401, and the database checks the secret again.

Test manually: `curl -H "Authorization: Bearer <secret>" https://<your-app>/api/cron/deadline-reminders` should return `{"ok":true,"created":N}`.

## 7. Try it

```bash
npm install
npm run dev
```

1. Register at <http://localhost:3000/register>, then complete onboarding.
2. In onboarding (or **Members → Invite**), generate an invite link.
3. Open the link in a private window and register a second account. You'll join as the invited role.
4. Create tasks, drag them across the board, and watch the other window update live.
5. Open a project → **Resources** → upload a PDF and an image, preview them, download one; open a task and attach a file; create a project from a template; open **Deliverables**, approve one and **Confirm submission**; check **Submission Center** and **Calendar**.
6. Open **Team Chat** in both windows: send a message, `@mention` the other user (the bell lights up), reply, edit, delete, then use **Create task** on a message.

## Security notes

- **Never** put the service-role key in this app or in any `NEXT_PUBLIC_*` variable. The app doesn't need it.
- All authorization lives in Postgres (RLS + `SECURITY DEFINER` RPCs with explicit role checks), so hiding a button is never the only protection.
- Invite tokens are 192-bit random values. Only their SHA-256 hash is stored, and clients can't read the hash column.
- To re-run the permission test-suite locally against plain PostgreSQL: `npm run test:db`.

## Troubleshooting

| Symptom | Fix |
|---|---|
| "Missing environment variable NEXT_PUBLIC_SUPABASE_URL" | Create `.env.local` and restart `npm run dev` |
| Redirected to `/login?error=link` after clicking an email | Add `/auth/callback` to Redirect URLs, or use the `token_hash` templates above |
| "permission denied for function create_workspace" | Migration 3 didn't run. Re-run it. |
| Avatar upload fails | Check the `avatars` bucket exists (migration 3) |
| Board / chat / bell doesn't update live | Check the realtime publication (step 5) |
| No #general in Team Chat | Migration 4 didn't run |
| "File storage isn't set up yet" when uploading | Migration 6 didn't run (bucket `project-files` missing) |
| Upload fails at ~0 % with 413 | Global Storage upload limit is below 25 MB (Storage → Settings) |
| Preview/download says "Couldn't create a secure link" | The file was removed from Storage manually, or the user isn't a member |
| No deadline reminders | Scheduler not set up (step 6b) |
| `/api/cron/...` returns 503 | `CRON_SECRET` missing or shorter than 32 chars |
| `/api/cron/...` returns 500 "rejected the scheduler secret" | Hash in `private.scheduler_secrets` doesn't match `CRON_SECRET` |
