# P06 Final MVP Completion Report

## Completed

- Added workspace-wide search for projects, tasks, messages, channels, resources, deliverables, and milestones. Search supports Ctrl+K/Cmd+K, debounce, grouped results, snippets, project context, empty/loading states, and result navigation. Every search requires membership in the requested workspace, filters by its ID, and uses the authenticated Supabase client so RLS remains enforced.
- Added account theme selection (light/dark/system) with persistent account settings and matching global dark design tokens.
- Added private in-app notification preferences. A separate `account_preferences` table is readable and editable only by its owner. Notification generation checks the recipient's assignment, mention, comment, activity, and reminder settings. This is in-app only; email delivery is not configured.
- Polished onboarding copy in Indonesian and connected the existing project-template picker/editor to first-project setup. Users may still skip onboarding.
- Existing profile editing/password reset, owner-protected workspace settings, invitations, membership and role controls remain in place.
- Added additive migration `supabase/migrations/20261206000007_p06_preferences.sql` and updated the Supabase setup guide.

## Security review

- Search validates the workspace ID, confirms current membership, uses explicit workspace predicates, and runs through the user's Supabase session. Search results do not use service-role credentials.
- Preferences are held outside the team-visible profile table, with RLS scoped to `auth.uid()` and column-limited update grants.
- Existing P0–P05 RLS, server authorization, invite token hashing, and private file-storage controls were reviewed in the existing migrations and security tests; this P06 change does not relax those policies.
- No service-role or AI keys were added. AI Assistant is not present in this checkout.
- Live multi-account Supabase verification was unavailable; run the migration before beta and test with accounts in separate workspaces.

## Verification

| Check | Result |
|---|---|
| TypeScript (`npm run typecheck`) | Pass |
| ESLint (`npm run lint`) | Pass |
| Unit tests (`npm test`) | Pass, 22 tests across 3 files |
| Production build (`npm run build`) | Pending final run |
| Database security suite (`npm run test:db`) | Not run: Windows Bash launch was blocked with `E_ACCESSDENIED`; local PostgreSQL tools are unavailable |
| P06 browser E2E | Not run: no Playwright/E2E suite or logs are included in this checkout |
| Live Supabase / manual multi-user verification | Not run: no valid production connection credentials in this environment |

Historical P05 E2E results in `IMPLEMENTATION_REPORT.md` are not counted as P06 verification.

## Remaining limitations and launch requirements

- Apply migrations 1–7 in order; an existing P05 database only needs migration 7 for P06 preferences.
- Configure Supabase Auth redirect URLs, public URL/anon key, site URL, and cron secret as described in `SUPABASE_SETUP.md`.
- Email notifications and AI Assistant are not implemented/configured.
- Search returns up to five matches per entity group and searches primary titles (message body for messages); it is intended for the beta-sized workspace dataset.
- P05 limitations remain documented in `IMPLEMENTATION_REPORT.md`, including no antivirus content scanning and no background cleanup for orphaned storage objects.

## Run locally

1. Install Node.js 20+ and dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and fill in the Supabase URL, anon/publishable key, site URL, and timezone.
3. Apply all SQL files under `supabase/migrations/` in filename order in Supabase SQL Editor, or link the project and run `npx supabase db push`.
4. Start with `npm run dev`; open `http://localhost:3000`.
5. Run checks with `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`.

Do not include a real `.env.local`, service-role key, or API secret in shared archives.
