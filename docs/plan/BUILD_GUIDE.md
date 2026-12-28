# Build Guide: Stori

Tags: **N** navigate (must), **A** allocate, **P** prioritise, **O** orchestrate.

## Phase 0: PreD
- [x] **0.1 [N] Audit the live app.** Done when broken items are listed. (`/api/health`: AI off, accounts and forms in memory, no billing.)
- [x] **0.2 [N] Name the customer and alternatives.** Done when the price has a reason. Alternatives rejected: generic chatbot wrapper (no moat), full Final Draft clone (too big), free tool with ads (no revenue).
- [x] **0.3 [A] Success criteria and unknowns.** Unknowns: real AI cost per user, willingness to pay, legal review.

## Phase 1: Design
- [x] **1.1 [N] Architecture** (`architecture.mmd`). Done when every data path is drawn.
- [x] **1.2 [N] Plans and limits** in one file (`src/lib/plans.ts`).
- [x] **1.3 [A] Flows:** visitor → try as guest → sign up → draft → limit → checkout → portal.
- [x] **1.4 [P] Edge cases:** no database, no Stripe, no AI, webhook replays, out-of-order events, deletion with an active subscription.

## Phase 2: Development
- [x] **2.1 [N] AI on Vercel.** Read the OIDC token per request. Done when health reports the gateway on a deployment.
- [x] **2.2 [N] Spend caps.** Lower limits plus a global free-tier daily cap. Done when the smoke test gets a 429.
- [x] **2.3 [N] No-database mode.** Sign-up and forms say they are closed instead of losing data.
- [x] **2.4 [N] Billing** (`server/billing/stripe.ts`). Done when a signed webhook changes a plan and a forged one is rejected.
- [x] **2.5 [N] Terms, privacy, export, delete.**
- [x] **2.6 [A] Writer and Owner dashboards.** Owner view refuses anyone not in `ADMIN_EMAILS`.
- [x] **2.7 [A] Landing page.** No invented numbers or quotes.
- [x] **2.8 [P] Import.** Done when a Fountain file and a text manuscript become scenes and chapters.
- [x] **2.9 [P] Skills.** Done when the agent can list and load a skill.
- [x] **2.10 [P] Smoke test** (`npm test`).

**Verified on 28 Dec 2026:** type check, production build, `npm test`, database script run twice on an embedded Postgres, browser walkthrough on desktop and phone width.
**Not verified:** real Supabase, real Stripe, real AI replies, and the deployed Vercel function.

## Phase 3: Deployment
- [ ] **3.1 [N] Database** (LAUNCH_CHECKLIST §1). Done when `/api/health` shows `"auth":"supabase"`.
- [ ] **3.2 [N] AI budget** (§2). Done when a guest can generate an outline on the preview.
- [ ] **3.3 [N] Stripe sandbox** (§3). Done when a test purchase shows Pro.
- [ ] **3.4 [A] Preview review:** phone and laptop, sign up, draft, export, delete account.
- [ ] **3.5 [A] Legal review** of `/terms` and `/privacy`.
- [ ] **3.6 [N] Merge to `main`** and verify `curl https://stori-inky.vercel.app/api/health`.
- [ ] **3.7 [P] Live Stripe keys.**

## Phase 4: Debug and iterate
- [ ] **4.1 [N] Watch** Vercel runtime errors daily for week one.
- [ ] **4.2 [A] Interview five users**; write down where they stop.
- [ ] **4.3 [A] Measure AI cost** per action; adjust `src/lib/plans.ts`.
- [ ] **4.4 [P] Password-reset page and welcome email.**
- [ ] **4.5 [O] Composio export, MCP server, teams**, only if users ask.
