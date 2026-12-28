# Launch checklist (only you can do these)

Do them in order. Where it says "env var": Vercel → your **stori** project → Settings → Environment Variables. Add it for Production and Preview, then redeploy.

## 1. Database (nothing else works without it)
- [ ] Get a Supabase project. Your free organisations already hold two active projects each, so either upgrade one organisation, or reuse an existing project (every Stori table starts with `stori_`, but its sign-ups would be shared with that app, so a separate project is better).
- [ ] Supabase → SQL Editor → paste all of `supabase/schema.sql` → Run.
- [ ] Env vars: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- [ ] Supabase → Authentication → URL Configuration → Site URL = your live address.

## 2. AI
- [ ] Vercel → AI Gateway (team that owns the project): **add a credit card**. Without it every AI request is refused, even though there is free credit.
- [ ] On the same page set a monthly **budget**. This is your hard stop on spend.
- [ ] No key needed on Vercel. Optional: `AI_GATEWAY_API_KEY`.

## 3. Payments
- [ ] Stripe → start in a **sandbox** (test mode).
- [ ] Developers → API keys → create a **restricted** key with write access to Customers, Checkout Sessions, Billing portal, Subscriptions, Products and Prices. Env var `STRIPE_SECRET_KEY`.
- [ ] Developers → Webhooks → add `https://YOUR-SITE/api/billing/webhook` with events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`, `charge.refunded`, `charge.dispute.created`, `radar.early_fraud_warning.created`. Env var `STRIPE_WEBHOOK_SECRET`.
- [ ] Settings → Billing → Customer portal → turn it on (allow cancel and plan switch).
- [ ] Sales tax: talk to an accountant about Stripe Tax before selling widely.
- [ ] The two products and prices are created automatically on the first checkout.

## 4. You
- [ ] Env var `ADMIN_EMAILS` = the email you sign up with. The **Owner** tab appears after you confirm that email and sign in.
- [ ] Env var `APP_URL` = your live address. `SESSION_SECRET` = any long random text.
- [ ] Env var `SUPPORT_EMAIL` = the address shown on the legal pages.

## 5. Before taking real money
- [ ] Test purchase with card `4242 4242 4242 4242`, any future date, any CVC. Plan becomes Pro. Cancel in the portal; it returns to Free at period end.
- [ ] Have someone qualified read `/terms` and `/privacy`.
- [ ] Switch Stripe to live keys and a live webhook.
