# KPI & Tracking: Stori

**North star:** weekly writers who approve at least one draft.

```
Revenue (MRR)
├── Paying users   = signups × activation × free-to-paid
│   ├── Signups        (landing visits → account)
│   ├── Activation     (first approved draft within 7 days, target 40%)
│   └── Free → paid    (target 10%)
└── Price per user     ($19 Pro, $49 Studio)
Guardrail: AI cost per paying user under 25% of price
```

## Weekly review (15 minutes, Monday)
1. Owner dashboard: signups, paying, MRR, AI actions.
2. Stripe: new, cancelled, failed payments.
3. Vercel AI Gateway: spend.
4. Read every inquiry. Email one customer.

## Decide at day 30
- Under 20 signups: fix distribution, not features.
- Signups but no activation: fix the first-run flow.
- Activation but no payment: test price and the Pro limits.

Unit cost is **not yet measured**. Check it after the first 100 AI actions and adjust limits in `src/lib/plans.ts`.
