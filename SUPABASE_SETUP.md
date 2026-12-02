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

The five files in `supabase/migrations/` must run **in order**. If you already ran 1–3 for P0–P1, just run **4 and 5**; they're additive and backfill channels for existing workspaces and projects without touching existing data.

| File | Contents |
|---|---|
| `20261202000001_core_schema.sql` | Enums, 9 tables, constraints, indexes, `updated_at` triggers, profile-on-signup trigger |
| `20261202000002_functions_and_triggers.sql` | Authorization helpers, integrity triggers, activity log triggers, RPCs (workspace, invites, roles) |
| `20261202000003_rls_policies.sql` | RLS policies, table/column/function grants, realtime publication, `avatars` storage bucket + policies |
| `20261203000004_team_communication.sql` | **P02**: `channels`, `messages`, `message_mentions`, `tasks.source_message_id`, `send_message`/`edit_message` RPCs, triggers, RLS, trigram search index, channel backfill |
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

## 6. Storage (avatars)

Migration 3 creates a public `avatars` bucket (2 MB limit; png/jpeg/webp/gif). Users can only write inside `avatars/<their-user-id>/`. The server action also rejects avatar URLs that don't point to the user's own folder in this bucket.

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
5. Open **Team Chat** in both windows: send a message, `@mention` the other user (the bell lights up), reply, edit, delete, then use **Create task** on a message.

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
| No deadline reminders | Scheduler not set up (step 6b) |
| `/api/cron/...` returns 503 | `CRON_SECRET` missing or shorter than 32 chars |
| `/api/cron/...` returns 500 "rejected the scheduler secret" | Hash in `private.scheduler_secrets` doesn't match `CRON_SECRET` |
