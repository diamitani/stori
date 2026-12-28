# Execution Handoff: Stori

## 1. Context
**Done:** audit, plan, and the first sellable release (billing, dashboards, skills, import, legal, landing, smoke test).
**Handed off:** D3 deployment and D4 iteration.
**Expected output:** a live site where a stranger can sign up, draft, pay and cancel.

## 2. Prompt (copy and paste)
```
You are taking over Stori (diamitani/stori) at D3.
Goal: a stranger can sign up, draft, pay and cancel on the live site.
Read docs/plan/README.md, BUILD_GUIDE.md (Phase 3 onward) and LAUNCH_CHECKLIST.md.
Run npm install, npm run lint, npm test, npm run build first and report results.
The owner is a beginner: explain each dashboard click in plain English.
Constraints: secrets only in Vercel env vars; never pause or delete the owner's Supabase projects;
no push to main without approval; no live-mode Stripe until the test purchase passes.
Start with Task 3.1.
```

## 3. Guardrails
**Never without approval:** delete data or projects, expose secrets, push to production, send email or messages, destructive SQL, live payments.
**Ask first:** writes to production, spending money, changing prices or limits, new third-party services.
**Free to do:** read code, edit on a branch, run tests, write docs, read-only checks.

## 4. Stop and ask the owner if
Keys or database are missing; a test purchase does not change the plan; data could be lost; a security problem appears; the task grows beyond the Build Guide.

## 5. Chain
Previous: AI build session (2026-12-28). Next: deployment session once keys exist.
