/**
 * Plan limits + usage metering for every AI action.
 *
 * - Guests (not signed in) are metered by a hashed IP address.
 * - Signed-in users are metered by account and plan (stori_profiles.plan).
 * - Each AI action writes a row to public.stori_usage_events when Supabase is configured
 *   (with model + token counts, so you can see real cost per user), and is mirrored in
 *   memory so limits still work in local development.
 */
import crypto from 'crypto';
import type { Request } from 'express';
import type { PlanTier, UsageSnapshot, UserAccount } from '../src/types/stori.ts';
import { getSupabaseAdmin } from './supabase/client.ts';

export const DAILY_AI_ACTIONS: Record<PlanTier | 'guest', number> = {
  guest: 10,
  free: 40,
  pro: 400,
  studio: 2000,
};

export interface UsageIdentity {
  userId: string | null;
  plan: PlanTier | 'guest';
  ipHash: string;
}

export class QuotaExceededError extends Error {
  status = 429;
  constructor(public usage: UsageSnapshot) {
    super(
      usage.plan === 'guest'
        ? `You've used today's ${usage.limit} free AI actions. Create a free account for ${DAILY_AI_ACTIONS.free} per day.`
        : `You've reached today's limit of ${usage.limit} AI actions on the ${usage.plan} plan. It resets at midnight UTC.`
    );
  }
}

const memoryCounts = new Map<string, number>(); // `${day}:${key}` -> units

function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function nextResetIso() {
  const d = new Date();
  d.setUTCHours(24, 0, 0, 0);
  return d.toISOString();
}

function isUuid(value: string | null) {
  return Boolean(value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value));
}

export function hashIp(req: Request): string {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = forwarded || req.socket.remoteAddress || 'unknown';
  const salt = process.env.SESSION_SECRET || 'stori';
  return crypto.createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 32);
}

export function identityFor(req: Request, user: UserAccount | null): UsageIdentity {
  return { userId: user?.id || null, plan: user ? user.plan || 'free' : 'guest', ipHash: hashIp(req) };
}

function memoryKey(id: UsageIdentity) {
  return `${dayKey()}:${id.userId || `ip:${id.ipHash}`}`;
}

async function countToday(id: UsageIdentity): Promise<number> {
  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      // SQL function defined in supabase/migrations (sums today's units for one caller).
      const { data, error } = await admin.rpc('stori_usage_today', {
        p_user_id: isUuid(id.userId) ? id.userId : null,
        p_ip_hash: id.ipHash,
      });
      if (!error && data !== null && data !== undefined) {
        return Math.max(Number(data) || 0, memoryCounts.get(memoryKey(id)) || 0);
      }
    } catch {
      // fall through to memory
    }
  }
  return memoryCounts.get(memoryKey(id)) || 0;
}

export async function getUsage(id: UsageIdentity): Promise<UsageSnapshot> {
  const used = await countToday(id);
  const limit = DAILY_AI_ACTIONS[id.plan];
  return { plan: id.plan, used, limit, remaining: Math.max(0, limit - used), resetsAt: nextResetIso() };
}

/** Throws QuotaExceededError when the caller has fewer than `units` actions left today. */
export async function assertQuota(id: UsageIdentity, units = 1): Promise<UsageSnapshot> {
  const usage = await getUsage(id);
  if (usage.remaining < units) throw new QuotaExceededError(usage);
  return usage;
}

export async function recordUsage(
  id: UsageIdentity,
  event: { kind: string; units?: number; model?: string; inputTokens?: number; outputTokens?: number }
): Promise<UsageSnapshot> {
  const units = Math.max(1, Math.round(event.units || 1));
  const key = memoryKey(id);
  memoryCounts.set(key, (memoryCounts.get(key) || 0) + units);
  if (memoryCounts.size > 20000) memoryCounts.clear();

  const admin = getSupabaseAdmin();
  if (admin) {
    await admin
      .from('stori_usage_events')
      .insert({
        user_id: isUuid(id.userId) ? id.userId : null,
        ip_hash: id.ipHash,
        kind: event.kind.slice(0, 60),
        units,
        model: event.model?.slice(0, 120) || null,
        input_tokens: event.inputTokens || 0,
        output_tokens: event.outputTokens || 0,
      })
      .then(
        () => undefined,
        () => undefined
      );
  }
  return getUsage(id);
}

// --- Burst limiter: protects the AI endpoints from scripted abuse. ---
const windows = new Map<string, { start: number; count: number }>();

export function burstLimited(key: string, maxPerMinute = 20): boolean {
  const now = Date.now();
  const w = windows.get(key);
  if (!w || now - w.start > 60_000) {
    windows.set(key, { start: now, count: 1 });
    if (windows.size > 20000) windows.clear();
    return false;
  }
  w.count += 1;
  return w.count > maxPerMinute;
}
