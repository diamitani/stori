# Stori — product plan (POP package)

Start with this page. Everything else is detail.

## The business in five lines
- **Who pays:** indie writer-producers (micro and low budget film) first, novelists second.
- **Problem:** writing tools stop at the page. Production tools start at a finished script and cost more.
- **Promise:** idea to pitch-ready package (draft, cast, series bible, union-aware production plan), with the writer approving every change.
- **Price:** Free, Pro $19/month, Studio $49/month.
- **First goal:** 10 paying customers (about $200 to $300 per month recurring) within 90 days of launch.

## What the audit found on 28 Dec 2026
The live site at `stori-inky.vercel.app` loads, but `/api/health` showed:
1. **AI was off** (no key reached the running server). Nothing could be generated.
2. **Accounts were kept in server memory.** A new account disappears on the next restart.
3. **The contact and newsletter forms saved to memory too**, while telling visitors they were received.
4. **There was no way to pay.**

This release fixes 1 to 4 in code. Fix 2, 3 and 4 also need keys only you can add. See `LAUNCH_CHECKLIST.md`.

## Files
| File | What it answers |
|---|---|
| `PROJECT_MASTER_DOC.md` | Goals, features, tech, deployment, risks, PRD |
| `JTBD.md` | What the customer is trying to get done |
| `KPI_TRACKING.md` | Numbers to watch and when |
| `architecture.mmd` / `architecture.png` | How the parts connect |
| `BUILD_GUIDE.md` | Every task, in order, with "done when" |
| `EXECUTION_HANDOFF.md` | Paste-ready prompt for the next build session |
| `LAUNCH_CHECKLIST.md` | The clicks only you can do, in plain English |

## Intent brief
Turn Stori from a demo into a product someone can buy: fix what is broken in production, add billing and a dashboard, make the landing page honest and clear, and give the agent reusable skills.
