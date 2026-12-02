# AI Companion — build and test report (2026-12-03)

Reuses the Gemini integration (`gemini-3.5-flash-lite`), the AI rate limit and the approval-based task creation from Mission Control. No migration, no new dependency.

## Automated tests (fixture data)

| Item | Result |
|---|---|
| Personal context holds only the user's own tasks, no real ids; workload skipped when not needed | Pass |
| Project context chosen by intent; resource links and storage paths never sent | Pass |
| Invented project or member refs rejected; past dates dropped | Pass |
| History capped at 8; unknown preference keys rejected | Pass |
| Rate limiter, cache, provider error handling (shared with Mission Control) | Pass |

## Live model check (local, fictional data, one request each)

Daily plan, task breakdown (3 dated drafts), a question about judging criteria (the model said none were supplied instead of inventing them) and an email draft all returned parseable answers in under 2 s. The prompt was tightened slightly afterwards (overdue first, no tasks for writing) and that change was not re-run.

## NOT tested

- Logged-in browser flows, locally or in production: asking, approving tasks, saving preferences, copy.
- Brainstorm, explain, workload and decision requests against the live model.
- Project mode against the live model.
- Multi-account permission boundaries and `npm run test:db`.

## Known limitations

- "Personal" covers the current workspace only, to avoid mixing data between workspaces.
- Rate limit and cache are in memory per server instance, so they are not a hard quota.
- Long documents are cut by the output cap; ask section by section.
- Conversation history disappears when the browser tab closes.
- No evidence links in Companion answers (Mission Control has them).
- On Gemini's free tier, Google may use prompts to improve its products.
