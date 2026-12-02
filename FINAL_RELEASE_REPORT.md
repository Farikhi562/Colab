# Final release — 2026-12-03

## Done
- Plan rules enforced in the database: members (invite and join), active projects, file storage, AI credits.
- Everyone defaults to PIJAR. One designated account holds lifetime ORBIT (row in `account_entitlements`, not in source code).
- RAKIT/ORBIT shown as "Segera Hadir"; no checkout, no self-service plan change.
- Interface translated to Indonesian; database-generated messages and notifications are localised at display time.
- `/panduan` (18 sections, search, table of contents) and a dismissible onboarding checklist.
- Migrations `ai_credits` and `plan_enforcement` applied to production (additive).

## Tests
- TypeScript, ESLint, 51 unit tests, production build.
- PGlite (in-process Postgres with Supabase stubs): 17 plan/entitlement scenarios and 16 credit scenarios.
- Production database checked: both existing workspaces are owned by the premium account and resolve to ORBIT; signed-in users cannot write plan tables.

## Not verified
- Logged-in browser flows (premium or free account) on production.
- Real parallel requests.
- Translation was reviewed by source scan, not by clicking through every screen.

## Limitations
- Not implemented: "advanced project insights/intelligence" and "enhanced AI"; labelled "(menyusul)" on pricing. ORBIT does get twice the AI project context.
- Number of workspaces per user is not limited (up to 20), so each has its own 60 credits.
- Storage counts project files, not avatars. A member could overshoot slightly by preparing several uploads at once; registration still enforces the cap.
- Some proper terms stay as is (Milestone, Deliverable, Kanban, PIC, AI Companion, Mission Control, competition category names).
- Activity or content created before this release (e.g. template task titles) is not translated: it is user data.
