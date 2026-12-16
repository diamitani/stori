import React, { useState } from 'react';
import { X } from 'lucide-react';
import { storiApi } from '../lib/api';
import type { UserAccount } from '../types/stori';
import { StoriLogo } from './StoriLogo';

interface AuthModalProps {
  initialMode: 'signin' | 'signup';
  onClose: () => void;
  onSuccess: (user: UserAccount, token: string) => void;
}

const CREATIVE_ROLES = [
  'Novelist & Author',
  'Screenwriter',
  'Independent Producer',
  'Showrunner & Creator',
  'Development Executive',
];

export function AuthModal({ initialMode, onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState(CREATIVE_ROLES[0]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleForgotPassword() {
    setError(null);
    setNotice(null);
    if (!email) {
      setError('Enter your email address above, then click "Forgot password?" again.');
      return;
    }
    try {
      const res = await storiApi.requestPasswordReset(email);
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset email.');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const result =
        mode === 'signup'
          ? await storiApi.signUp({ name, email, password, role })
          : await storiApi.signIn({ email, password });
      if (result.token) {
        onSuccess(result.user, result.token);
      } else if (result.needsEmailConfirmation) {
        setMode('signin');
        setPassword('');
        setNotice(`Almost there — we sent a confirmation link to ${email}. Click it, then sign in here.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete request.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181715]/45 px-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[#E5E0D5] bg-[#FAF8F4] p-8 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <StoriLogo size="sm" />
            <h2
              id="auth-modal-title"
              className="mt-3 font-editorial text-2xl font-semibold tracking-tight text-[#181715]"
            >
              {mode === 'signup' ? 'Create your writing studio' : 'Welcome back to your desk'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-2 text-[#5C5852] transition-colors hover:bg-[#F2EFE9] hover:text-[#181715]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 flex rounded-lg bg-[#F2EFE9] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              mode === 'signup'
                ? 'bg-white text-[#181715] shadow-xs'
                : 'text-[#5C5852] hover:text-[#181715]'
            }`}
          >
            Create Account
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError(null);
            }}
            className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              mode === 'signin'
                ? 'bg-white text-[#181715] shadow-xs'
                : 'text-[#5C5852] hover:text-[#181715]'
            }`}
          >
            Sign In
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === 'signup' && (
            <div>
              <label className="block text-sm font-medium text-[#181715]">Full name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Elena Vance"
                className="mt-1.5 w-full rounded-lg border border-[#E5E0D5] bg-white px-3.5 py-2.5 text-sm text-[#181715] placeholder:text-[#9A9389] focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-[#181715]">Email address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@studio.com"
              className="mt-1.5 w-full rounded-lg border border-[#E5E0D5] bg-white px-3.5 py-2.5 text-sm text-[#181715] placeholder:text-[#9A9389] focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#181715]">Password</label>
            <input
              type="password"
              required
              minLength={mode === 'signup' ? 8 : 1}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'}
              className="mt-1.5 w-full rounded-lg border border-[#E5E0D5] bg-white px-3.5 py-2.5 text-sm text-[#181715] placeholder:text-[#9A9389] focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>

          {mode === 'signup' && (
            <div>
              <label className="block text-sm font-medium text-[#181715]">Primary focus</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E5E0D5] bg-white px-3.5 py-2.5 text-sm text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
              >
                {CREATIVE_ROLES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          )}

          {mode === 'signin' && (
            <button
              type="button"
              onClick={handleForgotPassword}
              className="-mt-2 text-xs font-medium text-[#1E3A5F] hover:underline"
            >
              Forgot password?
            </button>
          )}

          {notice && (
            <div className="rounded-lg border border-[#1E6B45]/30 bg-[#1E6B45]/5 px-3.5 py-2.5 text-sm text-[#1E6B45]">
              {notice}
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-[#9E2A2B]/30 bg-[#9E2A2B]/5 px-3.5 py-2.5 text-sm text-[#9E2A2B]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[#1E3A5F] px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-[#162C49] disabled:opacity-60"
          >
            {loading
              ? mode === 'signup'
                ? 'Creating your studio...'
                : 'Signing in...'
              : mode === 'signup'
              ? 'Create Free Account'
              : 'Sign In to Studio'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs leading-relaxed text-[#5C5852]">
          Every manuscript, screenplay, character profile, and cover you create stays yours.
        </p>
      </div>
    </div>
  );
}
