/**
 * End-to-end check of the API with a fake AI, fake Stripe and fake Supabase.
 * No real keys, no network, no money. Run with: npm test
 */
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, test } from 'node:test';
import Stripe from 'stripe';
import { createSampleProjects } from '../src/data/sampleProjects.ts';
import { parseFountain, parseManuscript } from '../src/lib/importers.ts';

const listen = (handler: http.RequestListener) =>
  new Promise<http.Server>((resolve) => {
    const server = http.createServer(handler).listen(0, '127.0.0.1', () => resolve(server));
  });
const urlOf = (s: http.Server) => `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
const body = (req: http.IncomingMessage) =>
  new Promise<string>((resolve) => {
    let data = '';
    req.on('data', (c) => (data += c)).on('end', () => resolve(data));
  });

// ---- fake AI gateway: replies from a queue, otherwise a plain answer
const aiQueue: object[] = [];
let aiOutage = false;
const respond = { thought: '', action: 'respond', tool: 'none', tool_input_json: '{}', response: 'Done.' };

// ---- fake Stripe
let subscriptions: object[] = [];
const stripeCalls: { path: string; form: URLSearchParams }[] = [];

// ---- fake Supabase (only what billing touches)
const profile = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Test Writer',
  email: 'writer@example.com',
  role: 'Screenwriter',
  plan: 'free',
  stripe_customer_id: null as string | null,
  created_at: new Date().toISOString(),
};
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  if (url.hostname !== 'fake.supabase.test') return realFetch(input, init);
  if (url.pathname === '/auth/v1/user') {
    return Response.json({ id: profile.id, email: profile.email, email_confirmed_at: profile.created_at });
  }
  if (url.pathname === '/rest/v1/stori_profiles') {
    if (request.method === 'PATCH') {
      Object.assign(profile, await request.json());
      return new Response(null, { status: 204 });
    }
    return Response.json([profile]);
  }
  return Response.json({ message: `unexpected ${url.pathname}` }, { status: 500 });
}) as typeof fetch;

let servers: http.Server[] = [];
let base = '';

const call = async (path: string, options: { method?: string; token?: string; json?: unknown; headers?: Record<string, string>; raw?: string } = {}) => {
  const res = await realFetch(base + path, {
    method: options.method || (options.json || options.raw ? 'POST' : 'GET'),
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...options.headers,
    },
    body: options.raw ?? (options.json ? JSON.stringify(options.json) : undefined),
  });
  return { status: res.status, data: (await res.json().catch(() => ({}))) as any };
};

before(async () => {
  const ai = await listen(async (req, res) => {
    await body(req);
    res.setHeader('content-type', 'application/json');
    if (aiOutage) {
      res.statusCode = 403;
      return res.end(JSON.stringify({ error: { message: 'add a credit card at https://vercel.com/private-team' } }));
    }
    res.end(JSON.stringify({ model: 'fake', choices: [{ message: { content: JSON.stringify(aiQueue.shift() || respond) } }] }));
  });
  const stripe = await listen(async (req, res) => {
    const url = new URL(req.url!, 'http://x');
    const form = new URLSearchParams(req.method === 'GET' ? url.search : await body(req));
    stripeCalls.push({ path: `${req.method} ${url.pathname}`, form });
    res.setHeader('content-type', 'application/json');
    const reply = (data: object) => res.end(JSON.stringify(data));
    if (url.pathname === '/v1/customers') return reply({ id: 'cus_1' });
    if (url.pathname === '/v1/subscriptions') return reply({ object: 'list', data: subscriptions });
    if (url.pathname === '/v1/prices') return reply(req.method === 'GET' ? { object: 'list', data: [] } : { id: 'price_new' });
    if (url.pathname === '/v1/checkout/sessions') return reply({ id: 'cs_1', url: 'https://checkout.test/cs_1' });
    res.statusCode = 404;
    reply({ error: { message: 'unexpected' } });
  });

  Object.assign(process.env, {
    AI_GATEWAY_BASE_URL: urlOf(ai),
    AI_GATEWAY_API_KEY: 'fake-key-for-tests',
    ADMIN_EMAILS: 'owner@example.com',
    STRIPE_API_HOST: urlOf(stripe),
  });
  for (const key of ['VERCEL', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_ANON_KEY', 'GEMINI_API_KEY']) delete process.env[key];

  const { createApp } = await import('../server/app.ts');
  const api = await listen(createApp());
  base = urlOf(api);
  servers = [ai, stripe, api];
});

after(() => servers.forEach((s) => s.close()));

const project = createSampleProjects()[0];
const chat = (token?: string) => call('/api/agent/chat', { token, json: { project, messages: [{ role: 'user', content: 'Check my logline' }] } });

describe('without a database (local mode)', () => {
  test('config and health', async () => {
    const { data } = await call('/api/config');
    assert.equal(data.accounts, true);
    assert.equal(data.billing, false);
    assert.equal((await call('/api/health')).data.ai.configured, true);
  });

  test('Showrunner lists and loads a skill', async () => {
    const { data } = await call('/api/skills');
    assert.equal(data.skills.length, 8);
    assert.ok(!data.skills[0].instructions, 'instructions stay on the server');
    aiQueue.push({ thought: '', action: 'call_tool', tool: 'use_skill', tool_input_json: '{"skill_id":"logline-doctor"}', response: '' });
    const reply = await chat();
    assert.equal(reply.status, 200);
    assert.deepEqual(reply.data.steps.map((s: any) => [s.tool, s.ok]), [['use_skill', true]]);
  });

  test('AI provider errors are not shown to visitors', async () => {
    aiOutage = true;
    const reply = await chat();
    aiOutage = false;
    assert.equal(reply.status, 500);
    assert.doesNotMatch(reply.data.error, /vercel|credit card/i);
  });

  test('guests are limited to 3 AI actions a day', async () => {
    assert.equal((await chat()).status, 200);
    assert.equal((await chat()).status, 200);
    assert.equal((await chat()).status, 429);
  });

  test('owner view, export and deletion', async () => {
    const signup = async (email: string) => (await call('/api/auth/signup', { json: { name: 'Person', email, password: 'correct-horse-9', role: 'Author' } })).data;
    const owner = await signup('owner@example.com');
    const writer = await signup('someone@example.com');
    assert.equal(owner.user.isAdmin, true);
    assert.equal((await call('/api/admin/overview', { token: writer.token })).status, 404);
    const overview = await call('/api/admin/overview', { token: owner.token });
    assert.equal(overview.data.users.total, 2);

    await call(`/api/projects/${project.id}`, { method: 'PUT', token: writer.token, json: { project } });
    assert.equal((await call('/api/account/export', { token: writer.token })).data.projects.length, 1);
    assert.equal((await call('/api/billing/checkout', { token: writer.token, json: { plan: 'pro' } })).status, 503);
    assert.equal((await call('/api/account', { method: 'DELETE', token: writer.token, json: { confirmEmail: 'wrong@example.com' } })).status, 400);
    assert.equal((await call('/api/account', { method: 'DELETE', token: writer.token, json: { confirmEmail: 'someone@example.com' } })).status, 200);
    assert.equal((await call('/api/auth/me', { token: writer.token })).status, 401);
  });

  test('a hosted server with no database refuses to take accounts or form entries', async () => {
    process.env.VERCEL = '1';
    try {
      assert.equal((await call('/api/config')).data.accounts, false);
      assert.equal((await call('/api/auth/signup', { json: { name: 'A B', email: 'a@b.co', password: 'correct-horse-9' } })).status, 503);
      assert.equal((await call('/api/marketing/newsletter', { json: { email: 'a@b.co' } })).status, 503);
    } finally {
      delete process.env.VERCEL;
    }
  });
});

describe('billing', () => {
  const secret = 'whsec_test_secret';
  const signed = (type: string, object: object) => {
    const payload = JSON.stringify({ id: 'evt_1', object: 'event', type, data: { object } });
    const signature = new Stripe('sk_test_x').webhooks.generateTestHeaderString({ payload, secret });
    return call('/api/billing/webhook', { raw: payload, headers: { 'stripe-signature': signature } });
  };

  before(() => {
    Object.assign(process.env, {
      SUPABASE_URL: 'https://fake.supabase.test',
      SUPABASE_ANON_KEY: 'anon',
      SUPABASE_SERVICE_ROLE_KEY: 'service',
      STRIPE_SECRET_KEY: 'rk_test_fake',
      STRIPE_WEBHOOK_SECRET: secret,
    });
  });

  test('checkout creates the price once and never pins payment methods', async () => {
    const res = await call('/api/billing/checkout', { token: 'tok', json: { plan: 'pro' } });
    assert.equal(res.data.url, 'https://checkout.test/cs_1');
    const session = stripeCalls.find((c) => c.path === 'POST /v1/checkout/sessions')!.form;
    assert.equal(session.get('mode'), 'subscription');
    assert.equal(session.get('customer'), 'cus_1');
    assert.match(session.get('integration_identifier')!, /^stori_checkout_[0-9a-f]{8}$/);
    assert.ok(![...session.keys()].some((k) => k.startsWith('payment_method_types')));
    assert.equal(stripeCalls.find((c) => c.path === 'POST /v1/prices')!.form.get('unit_amount'), '1900');
    assert.equal(profile.stripe_customer_id, 'cus_1');
  });

  test('a forged webhook changes nothing', async () => {
    const res = await call('/api/billing/webhook', { raw: '{"type":"customer.subscription.updated"}', headers: { 'stripe-signature': 't=1,v1=bad' } });
    assert.equal(res.status, 400);
    assert.equal(profile.plan, 'free');
  });

  test('the plan follows what Stripe says is being paid for', async () => {
    subscriptions = [{ id: 'sub_1', status: 'active', items: { data: [{ price: { id: 'price_new', lookup_key: 'stori_pro_monthly' } }] } }];
    assert.equal((await signed('customer.subscription.created', { customer: 'cus_1' })).status, 200);
    assert.equal(profile.plan, 'pro');
    // A subscriber still on a retired price keeps their plan.
    subscriptions = [{ id: 'sub_1', status: 'past_due', items: { data: [{ price: { id: 'price_old', lookup_key: null, metadata: { stori_plan: 'studio' } } }] } }];
    await signed('invoice.payment_failed', { customer: 'cus_1' });
    assert.equal(profile.plan, 'studio');
    subscriptions = [];
    await signed('customer.subscription.deleted', { customer: 'cus_1' });
    assert.equal(profile.plan, 'free');
  });
});

describe('importing drafts', () => {
  test('manuscript chapters and Fountain scenes', () => {
    const chapters = parseManuscript('Chapter 1\nThe road narrowed.\n\nChapter Two: Glass\nShe listened.');
    assert.deepEqual(chapters.map((c) => c.title), ['Chapter 1', 'Chapter Two: Glass']);
    const scenes = parseFountain('Title: X\n\nINT. CINEMA - NIGHT\n\nRain.\n\nARTHUR\n(quietly)\nWe are closed.\n\nEXT. STREET - DAY\n\nA courier waits.');
    assert.equal(scenes.length, 2);
    assert.equal(scenes[0].timeOfDay, 'NIGHT');
    assert.deepEqual(scenes[0].blocks.map((b) => b.type), ['slugline', 'action', 'character', 'parenthetical', 'dialogue']);
  });
});
