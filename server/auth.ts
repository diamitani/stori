/**
 * Stori accounts.
 *
 * Production: Supabase Auth (email + password, email confirmation, password reset,
 * refresh tokens). Profile data (name, role, plan) lives in public.stori_profiles.
 *
 * Local development (no Supabase env vars): an in-memory scrypt account store with the
 * same API shape, so the app runs with zero setup. Accounts reset on restart.
 */
import crypto from 'crypto';
import type { PlanTier, UserAccount } from '../src/types/stori.ts';
import {
  createSupabaseAnonClient,
  getSupabaseAdmin,
  isSupabaseAuthConfigured,
} from './supabase/client.ts';

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // epoch ms
}

export interface AuthResult {
  user: UserAccount;
  session: AuthSession | null;
  needsEmailConfirmation?: boolean;
}

const VALID_PLANS: PlanTier[] = ['free', 'pro', 'studio'];

function cleanSignup(params: { name: string; email: string; password: string; role?: string }) {
  const name = params.name.trim().slice(0, 80);
  const email = params.email.trim().toLowerCase().slice(0, 120);
  const role = (params.role || 'Author & Screenwriter').trim().slice(0, 60);
  if (name.length < 2) throw new Error('Please enter your full name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Please enter a valid email address.');
  if (!params.password || params.password.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }
  return { name, email, role, password: params.password };
}

export function authMode(): 'supabase' | 'local' {
  return isSupabaseAuthConfigured() ? 'supabase' : 'local';
}

/**
 * Without a database, accounts live in server memory. That is fine on your laptop, but on a
 * hosted server they vanish on restart, so sign-up stays closed there until Supabase is set.
 */
export function accountsAvailable(): boolean {
  return isSupabaseAuthConfigured() || !process.env.VERCEL;
}

function isAdminEmail(email: string) {
  return (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}

export async function deleteAccountRecord(userId: string): Promise<void> {
  verifiedTokenCache.clear();
  const admin = getSupabaseAdmin();
  if (admin && isSupabaseAuthConfigured()) {
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) throw new Error('Could not delete the account.');
    return;
  }
  const stored = localById.get(userId);
  if (stored) localByEmail.delete(stored.email);
  localById.delete(userId);
  for (const [token, entry] of localRefreshTokens) {
    if (entry.userId === userId) localRefreshTokens.delete(token);
  }
}

export function listLocalUsers(): UserAccount[] {
  return [...localById.values()].map(publicLocal);
}

// ---------------------------------------------------------------------------
// Supabase implementation
// ---------------------------------------------------------------------------

interface ProfileRow {
  id: string;
  name: string;
  email: string;
  role: string;
  plan: PlanTier;
  created_at: string;
}

async function loadOrCreateProfile(authUser: {
  id: string;
  email?: string;
  created_at?: string;
  email_confirmed_at?: string;
  user_metadata?: Record<string, unknown>;
}): Promise<UserAccount> {
  const admin = getSupabaseAdmin();
  const meta = authUser.user_metadata || {};
  // Admin needs a confirmed address, so nobody can claim it by typing it into the sign-up form.
  const isAdmin = Boolean(authUser.email_confirmed_at) && isAdminEmail(authUser.email || '');
  const fallback: UserAccount = {
    isAdmin,
    id: authUser.id,
    name: String(meta.name || authUser.email?.split('@')[0] || 'Writer'),
    email: authUser.email || '',
    role: String(meta.role || 'Author & Screenwriter'),
    plan: 'free',
    createdAt: authUser.created_at || new Date().toISOString(),
  };
  if (!admin) return fallback;

  const { data } = await admin
    .from('stori_profiles')
    .select('id,name,email,role,plan,created_at')
    .eq('id', authUser.id)
    .maybeSingle<ProfileRow>();

  if (data) {
    return {
      isAdmin,
      id: data.id,
      name: data.name,
      email: data.email,
      role: data.role,
      plan: VALID_PLANS.includes(data.plan) ? data.plan : 'free',
      createdAt: data.created_at,
    };
  }

  // The on-signup trigger normally creates this row; this covers projects without it.
  await admin.from('stori_profiles').upsert({
    id: fallback.id,
    name: fallback.name,
    email: fallback.email,
    role: fallback.role,
    plan: 'free',
  });
  return fallback;
}

function toSession(s: { access_token: string; refresh_token: string; expires_at?: number; expires_in?: number }): AuthSession {
  const expiresAt = s.expires_at
    ? s.expires_at * 1000
    : Date.now() + (s.expires_in || 3600) * 1000;
  return { accessToken: s.access_token, refreshToken: s.refresh_token, expiresAt };
}

// Short cache so every API call doesn't round-trip to Supabase Auth.
const verifiedTokenCache = new Map<string, { user: UserAccount; until: number }>();

function tokenCacheKey(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// ---------------------------------------------------------------------------
// Local (in-memory) implementation
// ---------------------------------------------------------------------------

interface LocalUser extends UserAccount {
  passwordHash: string;
  salt: string;
}

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const localByEmail = new Map<string, LocalUser>();
const localById = new Map<string, LocalUser>();
const localRefreshTokens = new Map<string, { userId: string; expiresAt: number }>();

const ACCESS_TTL_MS = 60 * 60 * 1000;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function hashPassword(password: string, salt: string) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function signLocalAccessToken(userId: string): AuthSession {
  const expiresAt = Date.now() + ACCESS_TTL_MS;
  const encoded = Buffer.from(JSON.stringify({ sub: userId, exp: expiresAt })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const refreshToken = crypto.randomBytes(32).toString('base64url');
  localRefreshTokens.set(refreshToken, { userId, expiresAt: Date.now() + REFRESH_TTL_MS });
  return { accessToken: `${encoded}.${sig}`, refreshToken, expiresAt };
}

function verifyLocalAccessToken(token: string): UserAccount | null {
  const [encoded, signature] = token.split('.');
  if (!encoded || !signature) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as { sub?: string; exp?: number };
    if (!parsed.sub || !parsed.exp || Date.now() > parsed.exp) return null;
    const u = localById.get(parsed.sub);
    return u ? publicLocal(u) : null;
  } catch {
    return null;
  }
}

function publicLocal(u: LocalUser): UserAccount {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    plan: u.plan,
    createdAt: u.createdAt,
    isAdmin: !process.env.VERCEL && isAdminEmail(u.email),
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function signUp(params: {
  name: string;
  email: string;
  password: string;
  role?: string;
  redirectTo?: string;
}): Promise<AuthResult> {
  const clean = cleanSignup(params);

  const client = createSupabaseAnonClient();
  if (client) {
    const { data, error } = await client.auth.signUp({
      email: clean.email,
      password: clean.password,
      options: {
        data: { name: clean.name, role: clean.role },
        emailRedirectTo: params.redirectTo,
      },
    });
    if (error) throw new Error(error.message);
    if (!data.user) throw new Error('Unable to create account.');
    // Supabase returns a user with no identities when the email is already registered.
    if (data.user.identities && data.user.identities.length === 0) {
      throw new Error('An account with this email already exists. Please sign in instead.');
    }
    const user = await loadOrCreateProfile(data.user);
    return {
      user,
      session: data.session ? toSession(data.session) : null,
      needsEmailConfirmation: !data.session,
    };
  }

  if (localByEmail.has(clean.email)) {
    throw new Error('An account with this email already exists. Please sign in instead.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const stored: LocalUser = {
    id: `usr_${crypto.randomUUID().slice(0, 12)}`,
    name: clean.name,
    email: clean.email,
    role: clean.role,
    plan: 'free',
    createdAt: new Date().toISOString(),
    salt,
    passwordHash: hashPassword(clean.password, salt),
  };
  localByEmail.set(stored.email, stored);
  localById.set(stored.id, stored);
  return { user: publicLocal(stored), session: signLocalAccessToken(stored.id) };
}

export async function signIn(params: { email: string; password: string }): Promise<AuthResult> {
  const email = params.email.trim().toLowerCase();
  const client = createSupabaseAnonClient();
  if (client) {
    const { data, error } = await client.auth.signInWithPassword({ email, password: params.password });
    if (error || !data.session || !data.user) {
      if (error && /confirm/i.test(error.message)) {
        throw new Error('Please confirm your email address first — check your inbox for the link.');
      }
      throw new Error('Invalid email or password. Please check your credentials and try again.');
    }
    return { user: await loadOrCreateProfile(data.user), session: toSession(data.session) };
  }

  const stored = localByEmail.get(email);
  if (!stored) throw new Error('Invalid email or password. Please check your credentials and try again.');
  const derived = Buffer.from(hashPassword(params.password, stored.salt), 'hex');
  const existing = Buffer.from(stored.passwordHash, 'hex');
  if (derived.length !== existing.length || !crypto.timingSafeEqual(derived, existing)) {
    throw new Error('Invalid email or password. Please check your credentials and try again.');
  }
  return { user: publicLocal(stored), session: signLocalAccessToken(stored.id) };
}

export async function refreshSession(refreshToken: string): Promise<AuthResult> {
  if (!refreshToken) throw new Error('No session to refresh.');
  const client = createSupabaseAnonClient();
  if (client) {
    const { data, error } = await client.auth.refreshSession({ refresh_token: refreshToken });
    if (error || !data.session || !data.user) throw new Error('Your session expired. Please sign in again.');
    return { user: await loadOrCreateProfile(data.user), session: toSession(data.session) };
  }

  const entry = localRefreshTokens.get(refreshToken);
  localRefreshTokens.delete(refreshToken); // rotate
  if (!entry || entry.expiresAt < Date.now()) throw new Error('Your session expired. Please sign in again.');
  const stored = localById.get(entry.userId);
  if (!stored) throw new Error('Account not found.');
  return { user: publicLocal(stored), session: signLocalAccessToken(stored.id) };
}

export async function verifyAccessToken(token: string | null | undefined): Promise<UserAccount | null> {
  if (!token) return null;
  const admin = getSupabaseAdmin();
  if (admin && isSupabaseAuthConfigured()) {
    const key = tokenCacheKey(token);
    const cached = verifiedTokenCache.get(key);
    if (cached && cached.until > Date.now()) return cached.user;
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data.user) return null;
    const user = await loadOrCreateProfile(data.user);
    verifiedTokenCache.set(key, { user, until: Date.now() + 60_000 });
    if (verifiedTokenCache.size > 5000) verifiedTokenCache.clear();
    return user;
  }
  return verifyLocalAccessToken(token);
}

export async function signOut(params: { accessToken?: string | null; refreshToken?: string | null }) {
  if (params.accessToken) verifiedTokenCache.delete(tokenCacheKey(params.accessToken));
  if (params.refreshToken) localRefreshTokens.delete(params.refreshToken);
  const admin = getSupabaseAdmin();
  if (admin && isSupabaseAuthConfigured() && params.accessToken) {
    await admin.auth.admin.signOut(params.accessToken).catch(() => undefined);
  }
}

export async function requestPasswordReset(email: string, redirectTo?: string) {
  const client = createSupabaseAnonClient();
  if (!client) {
    throw new Error('Password reset needs Supabase. In local mode, create a new account instead.');
  }
  // Always succeed from the caller's view so this endpoint can't be used to probe emails.
  await client.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo }).catch(() => undefined);
}

export async function updateUserProfile(
  userId: string,
  updates: { name?: string; role?: string }
): Promise<UserAccount> {
  const name = updates.name && updates.name.trim().length >= 2 ? updates.name.trim().slice(0, 80) : undefined;
  const role = updates.role && updates.role.trim().length >= 2 ? updates.role.trim().slice(0, 60) : undefined;

  const admin = getSupabaseAdmin();
  if (admin && isSupabaseAuthConfigured()) {
    const patch: Record<string, string> = {};
    if (name) patch.name = name;
    if (role) patch.role = role;
    const { data, error } = await admin
      .from('stori_profiles')
      .update(patch)
      .eq('id', userId)
      .select('id,name,email,role,plan,created_at')
      .single<ProfileRow>();
    if (error || !data) throw new Error('Profile update failed.');
    verifiedTokenCache.clear();
    return { id: data.id, name: data.name, email: data.email, role: data.role, plan: data.plan, createdAt: data.created_at };
  }

  const stored = localById.get(userId);
  if (!stored) throw new Error('Account not found.');
  if (name) stored.name = name;
  if (role) stored.role = role;
  return publicLocal(stored);
}
