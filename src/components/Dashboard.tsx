/** The writer's home: projects, progress, usage, plan and account controls. */
import React, { useEffect, useState } from 'react';
import { Plus, Upload } from 'lucide-react';
import { platformApi, refreshSession, type SiteConfig } from '../lib/api';
import { importDraft, type ImportResult } from '../lib/importers';
import { PLANS } from '../lib/plans';
import { evaluateWorkflow } from '../lib/workflow';
import type { StorageSnapshot, StoryProject, UsageSnapshot, UserAccount } from '../types/stori';

interface Props {
  user: UserAccount | null;
  authToken: string | null;
  config: SiteConfig | null;
  projects: StoryProject[];
  onOpenProject: (id: string) => void;
  onNewProject: () => void;
  onImport: (result: ImportResult) => void;
  onUpgrade: (plan: 'pro' | 'studio') => void;
  onSignUp: () => void;
  onNotify: (msg: string) => void;
}

const card = 'rounded-xl border border-[#E5E0D5] bg-white p-5';
const primary = 'rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-medium text-white hover:bg-[#162C49]';
const secondary = 'rounded-lg border border-[#D8D1C4] bg-white px-4 py-2 text-xs font-medium hover:bg-[#F2EFE9]';

function Meter({ label, used, limit, note }: { label: string; used: number; limit: number; note: string }) {
  const percent = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <div>
      <div className="flex justify-between text-xs text-[#5C5852]">
        <span>{label}</span>
        <span className="tabular-nums">{note}</span>
      </div>
      <div className="mt-1.5 h-2 rounded-full bg-[#F2EFE9]" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className="h-2 rounded-full bg-[#1E3A5F]" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

const size = (bytes: number) =>
  bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;

export function Dashboard(props: Props) {
  const { user, authToken, config, projects, onNotify } = props;
  const [usage, setUsage] = useState<UsageSnapshot | null>(null);
  const [storage, setStorage] = useState<StorageSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmEmail, setConfirmEmail] = useState('');

  useEffect(() => {
    let live = true;
    const load = authToken ? platformApi.overview(authToken) : platformApi.usage(null).then((u) => ({ usage: u, storage: null }));
    load
      .then((r) => {
        if (!live) return;
        setUsage(r.usage);
        setStorage(r.storage);
      })
      .catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [authToken, user?.plan]);

  async function run(fn: () => Promise<void>) {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    }
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void run(async () => props.onImport(await importDraft(file)));
  }

  const downloadData = () =>
    run(async () => {
      const data = await platformApi.exportAccount(authToken!);
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'stori-account-export.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onNotify('Your data was downloaded.');
    });

  const deleteAccount = () =>
    run(async () => {
      await platformApi.deleteAccount(authToken!, confirmEmail);
      localStorage.clear();
      window.location.assign('/');
    });

  const plan = user ? PLANS[user.plan || 'free'] : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E5E0D5] pb-5">
        <div>
          <h1 className="font-editorial text-3xl font-semibold tracking-tight">{user ? `Welcome, ${user.name}` : 'Your desk'}</h1>
          <p className="mt-1 text-sm text-[#5C5852]">Pick up where you left off, or bring in something you already wrote.</p>
        </div>
        <div className="flex gap-2">
          <label className={`${secondary} inline-flex cursor-pointer items-center gap-1.5`}>
            <Upload className="h-3.5 w-3.5" /> Import a draft
            <input type="file" accept=".docx,.txt,.md,.fountain,.fdx" onChange={handleFile} className="sr-only" />
          </label>
          <button type="button" onClick={props.onNewProject} className={`${primary} inline-flex items-center gap-1.5`}>
            <Plus className="h-3.5 w-3.5" /> New story
          </button>
        </div>
      </div>

      {error && <p role="alert" className="rounded-lg border border-[#9E2A2B]/30 bg-[#9E2A2B]/5 px-4 py-2.5 text-xs text-[#9E2A2B]">{error}</p>}

      <div className="grid gap-4 md:grid-cols-2">
        <section className={`${card} space-y-4`}>
          <h2 className="text-sm font-semibold">{plan ? `${plan.name} plan` : 'Guest'}</h2>
          {usage && <Meter label="AI actions today" used={usage.used} limit={usage.limit} note={`${usage.used} of ${usage.limit}`} />}
          {storage && <Meter label="File storage" used={storage.usedBytes} limit={storage.limitBytes} note={`${size(storage.usedBytes)} of ${size(storage.limitBytes)}`} />}
          {!user && (
            <p className="text-xs text-[#5C5852]">
              {config?.accounts === false
                ? 'Accounts are not open yet. Your work is saved in this browser only; export a backup to keep it safe.'
                : 'Your work is saved in this browser. Create a free account to keep it on every device.'}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {!user && config?.accounts && <button type="button" onClick={props.onSignUp} className={primary}>Create free account</button>}
            {user && config?.billing && user.plan === 'free' && (
              <>
                <button type="button" onClick={() => props.onUpgrade('pro')} className={primary}>Upgrade to Pro, ${PLANS.pro.priceMonthly}/mo</button>
                <button type="button" onClick={() => props.onUpgrade('studio')} className={secondary}>Studio, ${PLANS.studio.priceMonthly}/mo</button>
              </>
            )}
            {user && config?.billing && user.plan !== 'free' && (
              <button type="button" className={secondary} onClick={() => run(async () => window.location.assign((await platformApi.portal(authToken!)).url))}>
                Manage billing
              </button>
            )}
            {user && config?.billing && <button type="button" className={secondary} onClick={() => void refreshSession()}>Refresh plan</button>}
          </div>
        </section>

        <section className={card}>
          <h2 className="text-sm font-semibold">Your stories</h2>
          <ul className="mt-3 divide-y divide-[#F2EFE9]">
            {projects.map((p) => {
              const flow = evaluateWorkflow(p);
              return (
                <li key={p.id} className="py-3">
                  <button type="button" onClick={() => props.onOpenProject(p.id)} className="w-full text-left">
                    <span className="font-editorial text-base font-semibold">{p.title}</span>
                    <span className="mt-1 block text-xs text-[#5C5852]">{flow.next ? `Next: ${flow.next.title}` : 'All steps complete'}</span>
                    <span className="mt-2 block"><Meter label="Progress" used={flow.done} limit={flow.total} note={`${flow.percent}%`} /></span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {user && authToken && (
        <section className={card}>
          <h2 className="text-sm font-semibold">Your data</h2>
          <p className="mt-1 text-xs text-[#5C5852]">Download a copy at any time. Deleting your account removes your stories and files and cancels any subscription. It cannot be undone.</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={downloadData} className={secondary}>Download my data</button>
            <input
              value={confirmEmail}
              onChange={(e) => setConfirmEmail(e.target.value)}
              placeholder="Type your email to delete"
              aria-label="Type your account email to confirm deletion"
              className="rounded-lg border border-[#E5E0D5] px-3 py-2 text-xs"
            />
            <button type="button" disabled={confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()} onClick={deleteAccount} className="rounded-lg bg-[#9E2A2B] px-4 py-2 text-xs font-medium text-white disabled:opacity-40">
              Delete account
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
