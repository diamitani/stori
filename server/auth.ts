import crypto from 'crypto';
import type { UserAccount } from '../src/types/stori.ts';

interface StoredUser extends UserAccount {
  passwordHash: string;
  salt: string;
}

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const usersByEmail = new Map<string, StoredUser>();
const usersById = new Map<string, StoredUser>();

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const existing = Buffer.from(storedHash, 'hex');
  if (derived.length !== existing.length) return false;
  return crypto.timingSafeEqual(derived, existing);
}

function signToken(userId: string): string {
  const payload = JSON.stringify({
    sub: userId,
    iat: Date.now(),
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  });
  const encoded = Buffer.from(payload).toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifyToken(token: string): UserAccount | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    if (!parsed.sub || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    const stored = usersById.get(parsed.sub);
    if (!stored) return null;
    return toPublicUser(stored);
  } catch {
    return null;
  }
}

function toPublicUser(stored: StoredUser): UserAccount {
  return {
    id: stored.id,
    name: stored.name,
    email: stored.email,
    role: stored.role,
    createdAt: stored.createdAt,
  };
}

export function registerUser(params: {
  name: string;
  email: string;
  password: string;
  role?: string;
}): { user: UserAccount; token: string } {
  const cleanName = params.name.trim().slice(0, 80);
  const cleanEmail = params.email.trim().toLowerCase().slice(0, 120);
  const cleanRole = (params.role || 'Author & Screenwriter').trim().slice(0, 60);

  if (cleanName.length < 2) {
    throw new Error('Please enter your full name.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (!params.password || params.password.length < 6) {
    throw new Error('Password must be at least 6 characters long.');
  }
  if (usersByEmail.has(cleanEmail)) {
    throw new Error('An account with this email already exists. Please sign in instead.');
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(params.password, salt);
  const stored: StoredUser = {
    id: `usr_${crypto.randomUUID().slice(0, 12)}`,
    name: cleanName,
    email: cleanEmail,
    role: cleanRole,
    createdAt: new Date().toISOString(),
    salt,
    passwordHash,
  };

  usersByEmail.set(cleanEmail, stored);
  usersById.set(stored.id, stored);

  return {
    user: toPublicUser(stored),
    token: signToken(stored.id),
  };
}

export function authenticateUser(params: {
  email: string;
  password: string;
}): { user: UserAccount; token: string } {
  const cleanEmail = params.email.trim().toLowerCase();
  const stored = usersByEmail.get(cleanEmail);
  if (!stored || !verifyPassword(params.password, stored.salt, stored.passwordHash)) {
    throw new Error('Invalid email or password. Please check your credentials and try again.');
  }
  return {
    user: toPublicUser(stored),
    token: signToken(stored.id),
  };
}

export function updateUserProfile(
  userId: string,
  updates: { name?: string; role?: string }
): UserAccount {
  const stored = usersById.get(userId);
  if (!stored) {
    throw new Error('Account not found.');
  }
  if (updates.name && updates.name.trim().length >= 2) {
    stored.name = updates.name.trim().slice(0, 80);
  }
  if (updates.role && updates.role.trim().length >= 2) {
    stored.role = updates.role.trim().slice(0, 60);
  }
  return toPublicUser(stored);
}
