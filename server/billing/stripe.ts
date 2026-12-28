/**
 * Stripe subscriptions.
 *
 * The rule that keeps this simple and correct: we never trust the contents of a webhook to
 * decide what someone has paid for. A webhook only tells us "something changed for customer X";
 * we then ask Stripe for that customer's current subscriptions and set the plan from the answer.
 * That makes repeated or out-of-order events harmless.
 */
import crypto from 'crypto';
import Stripe from 'stripe';
import type { PlanTier, UserAccount } from '../../src/types/stori.ts';
import { PLANS } from '../../src/lib/plans.ts';
import { getSupabaseAdmin, isSupabaseAuthConfigured } from '../supabase/client.ts';

type PaidPlan = Exclude<PlanTier, 'free'>;
const PAID: PaidPlan[] = ['studio', 'pro']; // highest first
/** past_due keeps access while Stripe retries the card. */
const ACTIVE = new Set(['active', 'trialing', 'past_due']);

export class BillingError extends Error {
  constructor(message: string, public status = 503) {
    super(message);
  }
}

/** Payments need both Stripe keys AND a database to remember who paid. */
export function billingEnabled(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET && isSupabaseAuthConfigured());
}

function requireBilling() {
  if (!billingEnabled()) throw new BillingError('Paid plans are not open yet.');
}

let cached: Stripe | null = null;
function stripe(): Stripe {
  requireBilling();
  if (!cached) {
    // STRIPE_API_HOST is only for the automated test, which uses a fake Stripe on localhost.
    const test = process.env.STRIPE_API_HOST ? new URL(process.env.STRIPE_API_HOST) : null;
    cached = new Stripe(
      process.env.STRIPE_SECRET_KEY!,
      test ? { host: test.hostname, port: Number(test.port), protocol: 'http' } : {}
    );
  }
  return cached;
}

const lookupKey = (plan: PaidPlan) => `stori_${plan}_monthly`;
const envPrice = (plan: PaidPlan) => process.env[`STRIPE_PRICE_${plan.toUpperCase()}`]?.trim();

/** Uses your own price if set, otherwise finds ours, otherwise creates it once. */
async function priceFor(plan: PaidPlan): Promise<string> {
  const configured = envPrice(plan);
  if (configured) return configured;
  const found = await stripe().prices.list({ lookup_keys: [lookupKey(plan)], active: true, limit: 1 });
  const amount = PLANS[plan].priceMonthly * 100;
  if (found.data[0]?.unit_amount === amount) return found.data[0].id;
  // First sale, or the price in plans.ts changed: never charge an amount the site does not show.
  // Existing subscribers stay on their old price and are still recognised by its metadata.
  const price = await stripe().prices.create(
    {
      currency: 'usd',
      unit_amount: amount,
      recurring: { interval: 'month' },
      lookup_key: lookupKey(plan),
      transfer_lookup_key: true,
      metadata: { stori_plan: plan },
      product_data: { name: `Stori ${PLANS[plan].name}`, metadata: { stori_plan: plan } },
    },
    { idempotencyKey: `stori-price-${plan}-${PLANS[plan].priceMonthly}` }
  );
  return price.id;
}

function planOfPrice(price: Stripe.Price): PaidPlan | null {
  return (
    PAID.find((p) => price.id === envPrice(p) || price.lookup_key === lookupKey(p) || price.metadata?.stori_plan === p) || null
  );
}

async function customerIdFor(userId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin()!
    .from('stori_profiles')
    .select('stripe_customer_id')
    .eq('id', userId)
    .maybeSingle<{ stripe_customer_id: string | null }>();
  return data?.stripe_customer_id || null;
}

async function ensureCustomer(user: UserAccount): Promise<string> {
  const existing = await customerIdFor(user.id);
  if (existing) return existing;
  const customer = await stripe().customers.create(
    { email: user.email, name: user.name, metadata: { stori_user_id: user.id } },
    { idempotencyKey: `stori-customer-${user.id}` }
  );
  const { error } = await getSupabaseAdmin()!
    .from('stori_profiles')
    .update({ stripe_customer_id: customer.id })
    .eq('id', user.id);
  if (error) throw new BillingError('Could not start checkout. Please try again.');
  return customer.id;
}

async function activeSubscriptions(customerId: string): Promise<Stripe.Subscription[]> {
  const subs = await stripe().subscriptions.list({ customer: customerId, status: 'all', limit: 20 });
  return subs.data.filter((s) => ACTIVE.has(s.status));
}

export async function createPortal(user: UserAccount, siteUrl: string): Promise<string> {
  requireBilling();
  const customer = await customerIdFor(user.id);
  if (!customer) throw new BillingError('There is no subscription to manage yet.', 400);
  const session = await stripe().billingPortal.sessions.create({ customer, return_url: `${siteUrl}/?billing=portal` });
  return session.url;
}

export async function createCheckout(user: UserAccount, plan: string, siteUrl: string): Promise<string> {
  requireBilling();
  if (plan !== 'pro' && plan !== 'studio') throw new BillingError('Choose Pro or Studio.', 400);
  const customer = await ensureCustomer(user);
  // Already subscribed: send them to the portal to switch plans, so they are never billed twice.
  if ((await activeSubscriptions(customer)).length) return createPortal(user, siteUrl);
  const session = await stripe().checkout.sessions.create({
    mode: 'subscription',
    customer,
    client_reference_id: user.id,
    line_items: [{ price: await priceFor(plan), quantity: 1 }],
    allow_promotion_codes: true,
    success_url: `${siteUrl}/?billing=success`,
    cancel_url: `${siteUrl}/?billing=cancelled`,
    integration_identifier: `stori_checkout_${crypto.randomBytes(4).toString('hex')}`,
  });
  if (!session.url) throw new BillingError('Could not start checkout. Please try again.');
  return session.url;
}

/** Sets a user's plan to whatever Stripe says they are currently paying for. */
export async function syncCustomerPlan(customerId: string): Promise<PlanTier> {
  const paid = (await activeSubscriptions(customerId))
    .flatMap((s) => s.items.data.map((i) => planOfPrice(i.price)))
    .filter(Boolean) as PaidPlan[];
  const plan: PlanTier = PAID.find((p) => paid.includes(p)) || 'free';
  const { error } = await getSupabaseAdmin()!
    .from('stori_profiles')
    .update({ plan })
    .eq('stripe_customer_id', customerId);
  if (error) throw new BillingError('Could not update the plan.'); // non-2xx makes Stripe retry
  return plan;
}

/** Refunds, disputes and fraud warnings need a human; record them for the Owner dashboard. */
async function recordAlert(type: string, chargeId: string | null) {
  console.warn(`[billing] ${type} on ${chargeId || 'unknown charge'} - review in the Stripe dashboard`);
  await getSupabaseAdmin()!
    .from('stori_activity')
    .insert({ user_id: null, project_id: null, action: `billing.${type}`, detail: { charge: chargeId } });
}

export async function handleWebhook(rawBody: Buffer, signature: string): Promise<{ received: true; plan?: PlanTier }> {
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(rawBody, signature, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch (err) {
    if (err instanceof BillingError) throw err;
    throw new BillingError('Invalid webhook signature.', 400);
  }
  const object = event.data.object as { customer?: string | { id: string } | null; id?: string; charge?: unknown };
  const customerId = typeof object.customer === 'string' ? object.customer : object.customer?.id;

  if (event.type === 'charge.refunded' || event.type === 'charge.dispute.created' || event.type === 'radar.early_fraud_warning.created') {
    const charge = event.type === 'charge.refunded' ? object.id : object.charge;
    await recordAlert(event.type, typeof charge === 'string' ? charge : null);
    return { received: true };
  }
  const relevant =
    event.type.startsWith('customer.subscription.') ||
    event.type.startsWith('checkout.session.') ||
    event.type.startsWith('invoice.');
  if (relevant && customerId) return { received: true, plan: await syncCustomerPlan(customerId) };
  return { received: true };
}

/** Used when an account is deleted: stop billing before the record disappears. */
export async function cancelAllSubscriptions(userId: string): Promise<void> {
  if (!billingEnabled()) return;
  const customer = await customerIdFor(userId);
  if (!customer) return;
  for (const sub of await activeSubscriptions(customer)) await stripe().subscriptions.cancel(sub.id);
}
