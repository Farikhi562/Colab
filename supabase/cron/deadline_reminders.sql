-- ═══════════════════════════════════════════════════════════════════════════
-- OPTION A (recommended): Supabase Cron — runs inside the database, no app
-- endpoint or secret needed. Run once in the SQL editor AFTER the migrations.
-- Dashboard → Integrations → Cron can also be used to create the same job.
-- ═══════════════════════════════════════════════════════════════════════════
create extension if not exists pg_cron with schema pg_catalog;

-- Every hour at minute 7. Idempotent: re-running never duplicates reminders.
select cron.schedule(
  'deadline-reminders',
  '7 * * * *',
  $$ select public.generate_deadline_reminders(now(), 'Asia/Jakarta'); $$
);

-- Inspect / manage:
--   select * from cron.job;
--   select * from cron.job_run_details order by start_time desc limit 20;
--   select cron.unschedule('deadline-reminders');

-- ═══════════════════════════════════════════════════════════════════════════
-- OPTION B: external scheduler (Vercel Cron → /api/cron/deadline-reminders).
-- 1. Generate a secret:   openssl rand -hex 32
-- 2. Set CRON_SECRET=<secret> in your hosting environment.
-- 3. Store its hash in the database (replace the placeholder, run once):
-- ═══════════════════════════════════════════════════════════════════════════
-- insert into private.scheduler_secrets (name, secret_hash)
-- values ('deadline_reminders', encode(extensions.digest('<paste-secret-here>', 'sha256'), 'hex'))
-- on conflict (name) do update set secret_hash = excluded.secret_hash;
