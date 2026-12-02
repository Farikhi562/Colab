# Brand, pricing and AI credits — report (2026-12-03)

## Delivered
- Public landing page at `/` (hero, problem, solution, AI, how it works, SCOPE, pricing, FAQ, final CTA, footer) with SEO and Open Graph metadata.
- PIJAR / RAKIT / ORBIT from one config file. Paid buttons are disabled "Coming Soon".
- AI credit pool per workspace: reserve, call provider, confirm or release. Meter on both AI pages and workspace settings.
- SCOPE coming-soon section, no engine, no CTA, no credit use.
- Payment gateway: **not implemented**.

## Tests
| Check | Result |
|---|---|
| TypeScript, ESLint | Pass |
| Unit tests (50) incl. plan values, DB/config limit match, credit kept only on success, exhausted/duplicate never call the provider | Pass |
| Migrations 1–8 and 16 quota scenarios on PGlite (in-process Postgres with Supabase stubs): limit, duplicate, release, month rollover, expiry, permissions | Pass |

## Not tested
- Truly parallel requests (PGlite has one connection). Concurrency safety relies on a per-workspace advisory lock.
- The migration on the real Supabase project.
- Logged-in browser flows, including credit meter and settings plan card.
- `npm run test:db` (no local PostgreSQL).

## Limitations
- Credits are enforced only after migration 8 is applied.
- Member, project, storage and workspace-count limits are not enforced.
- A workspace member calling the database functions directly could use up their own team's credits (never gain extra ones).
- If confirming a credit fails after a successful answer, that request is not charged.
- No Privacy Policy, Terms or contact details exist yet, so none are linked.
- Per-user hourly rate limit and 5-minute cache remain in memory per server instance.
