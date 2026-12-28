# Project Master Doc: Stori

**Generated:** 2026-12-28 · **Status:** Active · **Owner:** diamitani (repository owner)

## 1. Overview
**Name:** Stori (`diamitani/stori`)
**Description:** A story and production studio. A writer types an idea and builds a manuscript or screenplay, cast, series bible, cover and production plan. An agent (the Showrunner) helps, cites the built-in library, and never changes work without approval.
**Business use case:** Subscription software for independent writers and producers.

**Market position (checked Dec 2026, third-party listings, verify before quoting publicly):**

| Product | Focus | Listed price |
|---|---|---|
| Sudowrite | AI fiction drafting | $19 to $59 per month |
| Arc Studio, WriterDuet | Screenplay editors | about $6 to $10 per month, billed yearly |
| Final Draft | Screenplay editor | about $250 one time |
| StudioBinder, Filmustage | Production planning | about $49 to $79 per month |

Stori sits between them: one place from idea to production plan. It is not trying to out-format Final Draft. It exports to Fountain so writers can keep using it.

## 2. Project Goals (KPIs & Reporting)
**North star:** weekly writers who approve at least one new chapter, scene or plan.

| KPI | Baseline | 90-day target | Source | Cadence |
|---|---|---|---|---|
| Paying subscribers | 0 | 10 | Owner dashboard | Weekly |
| Monthly recurring revenue | $0 | $250 | Owner dashboard / Stripe | Weekly |
| Signups | 0 | 100 | Owner dashboard | Weekly |
| Activation (first approved draft) | unknown | 40% of signups | Activity log | Monthly |
| AI cost per paying user | unknown | under 25% of price | Usage tokens + AI Gateway | Monthly |

**Execution metrics (90 days):** 100 users, 3,000 AI actions, 500 exports.

| Milestone | Target date | Owner | Status |
|---|---|---|---|
| M1 Code for billing, dashboard, skills, import, legal | 2026-12-28 | diamitani | Built |
| M2 Database + Stripe keys added, preview tested | 2027-01-08 | diamitani | Not started |
| M3 Public launch | 2027-01-15 | diamitani | Not started |
| M4 First paying customer | 2027-01-31 | diamitani | Not started |
| M5 10 paying customers | 2027-04-15 | diamitani | Not started |

## 3. KPI Reporting Framework
- **Platforms:** the built-in Owner dashboard, Stripe dashboard (money truth), Vercel AI Gateway (AI spend truth).

| Source | Display | Type | Value |
|---|---|---|---|
| `stori_profiles` | Owner dashboard | Leading | Revenue |
| Stripe subscriptions | Stripe + dashboard estimate | Lagging | Revenue |
| `stori_usage_events` | Owner dashboard | Leading | Cost, engagement |
| `stori_inquiries`, `stori_subscribers` | Owner dashboard | Leading | Pipeline |

- **Daily:** signups, AI actions, inquiries. **Weekly:** MRR, paying count, activation. **Monthly:** churn, AI cost vs revenue.
- **Profit & loss ownership:** diamitani (repository owner) takes the credit and is accountable for misses.

## 4. Features
| # | Feature | NPAO | 4Ds | Status |
|---|---|---|---|---|
| 1 | AI works on the live site (Vercel OIDC), spend caps | N | D2 | Built |
| 2 | Honest "no database yet" mode (no vanishing accounts) | N | D2 | Built |
| 3 | Stripe subscriptions, portal, webhook | N | D2 | Built, needs keys |
| 4 | Terms, privacy, data export, account deletion | N | D2 | Built, legal review needed |
| 5 | Landing page rebuild with real screenshots and pricing | A | D2 | Built |
| 6 | Writer dashboard | A | D2 | Built |
| 7 | Owner dashboard | A | D2 | Built |
| 8 | Import drafts (.docx .txt .md .fountain .fdx) | P | D2 | Built |
| 9 | Skills library + agent `use_skill` tool | P | D2 | Built |
| 10 | Automated smoke test | P | D2 | Built |
| 11 | Password reset page, transactional email | P | D2 | Next |
| 12 | Google Drive / Notion export (Composio) | O | D1 | Later |
| 13 | MCP server so other AI tools can call Stori | O | D1 | Later |
| 14 | Team seats and shared projects | O | PreD | Later |

**Skills** are written playbooks the agent loads on demand (`skills/<name>/SKILL.md`). **Plugins** are groups of skills plus one integration, sold or shared as a pack; not built until skills show use. **Integrations** today: Supabase, Stripe, Vercel AI Gateway, Agent37. Next: Composio (Drive, Notion).

## 5. End Users
| User | Count (target) | Technical level | Access |
|---|---|---|---|
| Indie writer-producer | 70 | Non-technical | Web |
| Novelist | 30 | Non-technical | Web |
| Owner | 1 | Beginner | Owner dashboard |

## 6. Tech Stack
**Production:** TypeScript, React 19 + Vite + Tailwind, Express on Vercel Functions, Supabase (auth, Postgres, storage), Stripe, Vercel AI Gateway, Agent37 sandbox (optional).
**Development:** `npm run dev` locally; Vercel preview per branch; `npm test` smoke test.

**Key sheet (where secrets live, never the values):**

| Resource | Location | Owner |
|---|---|---|
| Supabase URL, anon key, service role key | Vercel project env vars | diamitani |
| Stripe restricted key, webhook secret | Vercel project env vars | diamitani |
| AI Gateway | Automatic on Vercel (OIDC). Budget set in Vercel dashboard | diamitani |

**Data resources:** `knowledge/` (library and SAG-AFTRA reference), `agents/` (specialists), `skills/` (playbooks), `supabase/migrations/`.

## 7. Build Plan
| Phase | Status |
|---|---|
| PreD research | Done |
| D1 design | Done |
| D2 development | Done for this release |
| D3 deployment | Waiting on merge and keys |
| D4 debug and iterate | Starts at launch |

Detail: `BUILD_GUIDE.md`.

## 8. Deployment Plan
- **Method:** push branch, Vercel builds a preview, review, merge to `main`, Vercel deploys production.
- **Rollback:** Vercel dashboard, Deployments, pick the previous good one, Promote. Database migrations only add things, so old code keeps working.
- **Access:** production deploys come from `main` only.

## 9. Testing Plan
| Type | How | Pass |
|---|---|---|
| Type check | `npm run lint` | no errors |
| Build | `npm run build` | succeeds |
| API smoke test | `npm test` (starts the API with fake AI and Stripe) | all checks pass |
| Manual | `LAUNCH_CHECKLIST.md` test purchase | plan changes to Pro, then back after cancel |

**Done means:** tests pass, preview checked, keys set, a test purchase works, then merge.

## 10. Tools & Scripts
| Tool | Purpose |
|---|---|
| Vercel | Hosting, AI Gateway |
| Supabase | Accounts, data, files |
| Stripe | Payments |
| `tests/smoke.test.ts` | End-to-end API check (`npm test`) |

## 11. Documentation Needed
| Document | Audience | Status |
|---|---|---|
| `README.md` setup | Owner | Done |
| `LAUNCH_CHECKLIST.md` | Owner | Done |
| Terms and Privacy pages | Customers | Draft, needs review |
| Help articles | Customers | Partly (Resources library) |

## 12. Next Steps
**First necessity:** give the app a real database. Without it nobody can have an account, so nobody can pay.
1. Add Supabase (new project or existing) and run the two migrations plus the billing one.
2. Add Stripe keys and the webhook.
3. Test purchase on the preview, merge, then invite five writers.

## 13. Collaborators
| Role | Who |
|---|---|
| Owner, manager, sponsor | diamitani |
| Builder | AI coding agent |

## 14. PRD
**Problem:** An indie writer-producer juggles a writing app, spreadsheets and union PDFs, and has nothing pitch-ready. Generic chatbots lose context and overwrite intent.
**Solution:** One project file that every room shares; an agent that proposes and the writer approves; a sourced library; exports in industry formats.
**In scope:** features 1 to 10. **Out of scope:** real-time collaboration, mobile apps, legal or payroll advice, guaranteed rate accuracy, usage-based billing.
**Success criteria:**
- [ ] A stranger can sign up, draft, pay, and cancel without help.
- [ ] Work survives sign-out and a new device.
- [ ] Every AI change is approved by a person.
- [ ] AI spend is capped.

**Non-functional:** pages load under 3 seconds on broadband; secrets only on the server; users see only their own rows; one AI provider outage falls back to another model.

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| AI bill higher than revenue | Medium | High | Lower free limits, global free cap, AI Gateway budget |
| Wrong union rate causes harm | Medium | High | Label as estimate, link to SAG-AFTRA, never quote from memory |
| Legal pages not reviewed | High | Medium | Marked draft; lawyer review before paid launch |
| Big incumbents add the same features | High | Medium | Stay narrow: indie idea-to-production |
| Nobody pays | Medium | High | Talk to 20 writers before building more |
