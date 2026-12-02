# AI Mission Control — testing summary (2026-12-03)

No AI Assistant existed in this codebase, so this is a new feature using the Gemini Interactions API through plain `fetch` (no new dependency, no migration).

## Setup

1. Create an API key in Google AI Studio.
2. Set `GEMINI_API_KEY` in `.env.local` and in Vercel → Project → Settings → Environment Variables (server only), then redeploy.
3. Optional: `GEMINI_MODEL`, `AI_RATE_LIMIT_PER_HOUR`.

## Checked by automated tests (mocked provider, fixture data)

| Item | Result |
|---|---|
| Progress, overdue, workload and blocker facts match the records; blockers link to real tasks | Pass |
| Context limits, open work first, no real ids in the prompt | Pass |
| Invented refs, unknown assignees, past or invalid dates removed from AI output | Pass |
| Approval rejects non-members, past dates, invalid ids, empty selection | Pass |
| Rate limiter and 5-minute cache expiry | Pass |
| Missing key, quota, truncation and network failures handled | Pass |

## NOT tested

- **Live Gemini output**: no API key was available. Request and response shapes follow the current documentation but have not been exercised against the real service.
- Answer quality, grounding and 7-day plan quality (needs the live model).
- Logged-in browser flow (ask, edit, approve, reject) and multi-account / cross-workspace attempts.
- Database security suite (`npm run test:db`).

## Limitations

- The 1,200-token cap can truncate a very broad question; the user is told to narrow it.
- Rate limit and cache are per server instance.
- Date suggestions are blocked if in the past; the model is asked, not forced, to stay before the submission date, so review drafts.
- Only chat in channels linked to the project is read.
