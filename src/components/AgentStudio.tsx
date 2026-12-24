import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Check,
  CircleAlert,
  Download,
  FileText,
  Loader2,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { storiApi } from '../lib/api';
import { downloadText, renderMarkdown } from '../lib/markdown';
import type {
  AgentChatMessage,
  AgentReply,
  AgentProposal,
  StagedDraftApproval,
  StoryProject,
  UsageSnapshot,
} from '../types/stori';

interface Turn {
  message: AgentChatMessage;
  result?: Omit<AgentReply, 'reply'>;
}

interface AgentStudioProps {
  project: StoryProject;
  authToken: string | null;
  isSignedIn: boolean;
  initialPrompt?: string | null;
  onConsumeInitialPrompt: () => void;
  onChangeProject: (updater: (prev: StoryProject) => StoryProject) => void;
  onStageApproval: (approval: StagedDraftApproval) => void;
  onOpenResource: (slug: string) => void;
  onRequireAccount: () => void;
  onNotify: (msg: string) => void;
}

const STARTERS = [
  'Score my logline and suggest a stronger version.',
  'Where does my outline sag? Check it against three-act structure.',
  'Analyze my manuscript — pacing, dialogue and overused words.',
  'Which SAG-AFTRA agreement fits my budget, and what will cast cost?',
  'Fill the query letter template for this project.',
  'Do I need performer consent to clone a voice in post?',
];

const HISTORY_KEY = (projectId: string) => `stori_showrunner_${projectId}`;

export function AgentStudio({
  project,
  authToken,
  isSignedIn,
  initialPrompt,
  onConsumeInitialPrompt,
  onChangeProject,
  onStageApproval,
  onOpenResource,
  onRequireAccount,
  onNotify,
}: AgentStudioProps) {
  const [turns, setTurns] = useState<Turn[]>(() => {
    try {
      const raw = sessionStorage.getItem(HISTORY_KEY(project.id));
      return raw ? (JSON.parse(raw) as Turn[]) : [];
    } catch {
      return [];
    }
  });
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState<UsageSnapshot | null>(null);
  const [applied, setApplied] = useState<Set<string>>(new Set());
  const endRef = useRef<HTMLDivElement | null>(null);

  // Reload conversation when switching stories.
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(HISTORY_KEY(project.id));
      setTurns(raw ? (JSON.parse(raw) as Turn[]) : []);
    } catch {
      setTurns([]);
    }
    setError(null);
  }, [project.id]);

  useEffect(() => {
    try {
      sessionStorage.setItem(HISTORY_KEY(project.id), JSON.stringify(turns.slice(-30)));
    } catch {
      // storage full — conversation still works in memory
    }
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns, project.id]);

  useEffect(() => {
    storiApi.getUsage(authToken).then(setUsage).catch(() => undefined);
  }, [authToken]);

  useEffect(() => {
    if (initialPrompt && !busy) {
      onConsumeInitialPrompt();
      void send(initialPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    setError(null);
    setInput('');
    const userTurn: Turn = { message: { role: 'user', content } };
    const history = [...turns, userTurn];
    setTurns(history);
    setBusy(true);
    try {
      const res = await storiApi.agentChat(
        { project, messages: history.map((t) => t.message) },
        authToken
      );
      const { reply, ...rest } = res;
      setTurns((prev) => [...prev, { message: { role: 'assistant', content: reply }, result: rest }]);
      setUsage(res.usage);
      if (res.approvals[0]) {
        onStageApproval(res.approvals[0]);
        onNotify('A draft is waiting for your review at the top of the studio.');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Showrunner could not answer right now.';
      setError(message);
      setTurns((prev) => prev.slice(0, -1));
      setInput(content);
      storiApi.getUsage(authToken).then(setUsage).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  function applyProposal(p: AgentProposal) {
    // Snapshot first so any Showrunner change can be undone from Version history.
    if (authToken) storiApi.saveVersion(project, authToken, `Before: ${p.label}`.slice(0, 140), 'agent').catch(() => {});
    onChangeProject((prev) => ({ ...prev, ...p.patch }));
    setApplied((prev) => new Set(prev).add(p.id));
    onNotify(`Applied: ${p.label}`);
  }

  return (
    <section className="flex min-h-[70vh] flex-col rounded-xl border border-[#E5E0D5] bg-white">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E0D5] px-6 py-4">
        <div>
          <h2 className="flex items-center gap-2 font-editorial text-xl font-semibold">
            <Sparkles className="h-4 w-4 text-[#1E3A5F]" />
            Showrunner
          </h2>
          <p className="mt-0.5 text-xs text-[#5C5852]">
            Your AI development partner for “{project.title}”. It researches, drafts and analyzes — you
            approve every change.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {usage && (
            <span
              className="rounded-full border border-[#E5E0D5] bg-[#FAF8F4] px-3 py-1 text-[11px] font-medium text-[#5C5852] tabular-nums"
              title={`Resets ${new Date(usage.resetsAt).toLocaleString()}`}
            >
              {usage.remaining}/{usage.limit} AI actions left today
            </span>
          )}
          {turns.length > 0 && (
            <button
              type="button"
              onClick={() => setTurns([])}
              className="text-xs font-medium text-[#5C5852] hover:text-[#181715]"
            >
              New conversation
            </button>
          )}
        </div>
      </div>

      {/* Conversation */}
      <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
        {turns.length === 0 && (
          <div className="mx-auto max-w-2xl py-6 text-center">
            <p className="font-editorial text-2xl font-semibold">What are we working on?</p>
            <p className="mt-2 text-sm text-[#5C5852]">
              Showrunner knows your outline, cast, chapters and scenes, and answers industry questions
              from Stori’s reviewed Resources library — with citations.
            </p>
            <div className="mt-6 grid gap-2 text-left sm:grid-cols-2">
              {STARTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className="rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-4 py-3 text-sm text-[#181715] transition-colors hover:border-[#1E3A5F]/40 hover:bg-white"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {turns.map((turn, idx) =>
          turn.message.role === 'user' ? (
            <div key={idx} className="flex justify-end">
              <div className="max-w-[80%] rounded-2xl rounded-br-md bg-[#1E3A5F] px-4 py-3 text-sm whitespace-pre-wrap text-white">
                {turn.message.content}
              </div>
            </div>
          ) : (
            <div key={idx} className="max-w-[92%] space-y-3">
              {turn.result && turn.result.steps.length > 0 && (
                <details className="rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-4 py-2.5 text-xs text-[#5C5852]">
                  <summary className="cursor-pointer font-medium text-[#181715]">
                    <Wrench className="mr-1.5 inline h-3.5 w-3.5" />
                    {turn.result.steps.length} step{turn.result.steps.length > 1 ? 's' : ''} ·{' '}
                    {turn.result.model.model}
                  </summary>
                  <ol className="mt-2 space-y-1.5">
                    {turn.result.steps.map((s, i) => (
                      <li key={i} className="flex items-start gap-2">
                        {s.ok ? (
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E6B45]" />
                        ) : (
                          <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9A6316]" />
                        )}
                        <span>
                          <span className="font-medium text-[#181715]">{s.label}</span> — {s.summary}
                          {s.durationMs > 0 && (
                            <span className="text-[#9A9389] tabular-nums"> · {(s.durationMs / 1000).toFixed(1)}s</span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ol>
                </details>
              )}

              <div
                className="stori-prose stori-prose-compact rounded-2xl rounded-bl-md border border-[#E5E0D5] bg-white px-5 py-4"
                dangerouslySetInnerHTML={{ __html: renderMarkdown(turn.message.content) }}
              />

              {turn.result && turn.result.citations.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[#5C5852]">Sources:</span>
                  {turn.result.citations.map((c) => (
                    <button
                      key={c.slug}
                      type="button"
                      onClick={() => onOpenResource(c.slug)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#E5E0D5] bg-[#FAF8F4] px-2.5 py-1 text-[#1E3A5F] hover:bg-white"
                    >
                      <BookOpen className="h-3 w-3" />
                      {c.title}
                    </button>
                  ))}
                </div>
              )}

              {turn.result?.proposals.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1E3A5F]/25 bg-[#1E3A5F]/[0.04] px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#181715]">{p.label}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-[#5C5852]">{p.description}</p>
                  </div>
                  <button
                    type="button"
                    disabled={applied.has(p.id)}
                    onClick={() => applyProposal(p)}
                    className="shrink-0 rounded-lg bg-[#1E3A5F] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#162C49] disabled:bg-[#1E6B45]"
                  >
                    {applied.has(p.id) ? 'Applied' : 'Apply to project'}
                  </button>
                </div>
              ))}

              {turn.result?.documents.map((d) => (
                <details key={d.id} className="rounded-lg border border-[#E5E0D5] bg-white">
                  <summary className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 text-sm font-medium">
                    <span className="inline-flex items-center gap-2">
                      <FileText className="h-4 w-4 text-[#1E3A5F]" />
                      {d.title}
                      {d.savedDocumentId && (
                        <span className="rounded-full bg-[#E8F0E6] px-2 py-0.5 text-[11px] font-medium text-[#2F5D2A]">
                          Saved to Workspace
                        </span>
                      )}
                    </span>
                    <span className="flex gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          navigator.clipboard.writeText(d.markdown).then(() => onNotify('Copied to clipboard.'));
                        }}
                        className="rounded-md border border-[#D8D1C4] px-2.5 py-1 text-xs hover:bg-[#F2EFE9]"
                      >
                        Copy
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          downloadText(`${d.title.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase()}.md`, d.markdown);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[#D8D1C4] px-2.5 py-1 text-xs hover:bg-[#F2EFE9]"
                      >
                        <Download className="h-3 w-3" /> .md
                      </button>
                    </span>
                  </summary>
                  <div
                    className="stori-prose stori-prose-compact max-h-96 overflow-y-auto border-t border-[#E5E0D5] px-5 py-4"
                    dangerouslySetInnerHTML={{ __html: renderMarkdown(d.markdown) }}
                  />
                </details>
              ))}

              {turn.result && turn.result.approvals.length > 1 && (
                <p className="text-xs text-[#9A6316]">
                  {turn.result.approvals.length - 1} more draft(s) were created — approve the first one,
                  then ask Showrunner to send the next.
                </p>
              )}
            </div>
          )
        )}

        {busy && (
          <div className="flex items-center gap-2 text-sm text-[#5C5852]">
            <Loader2 className="h-4 w-4 animate-spin" />
            Showrunner is working — searching, reading and running tools…
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      <div className="border-t border-[#E5E0D5] px-6 py-4">
        {error && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#9E2A2B]/30 bg-[#9E2A2B]/5 px-3.5 py-2.5 text-sm text-[#9E2A2B]">
            <span>{error}</span>
            {!isSignedIn && /account|limit/i.test(error) && (
              <button type="button" onClick={onRequireAccount} className="text-xs font-semibold underline">
                Create a free account
              </button>
            )}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
          className="flex items-end gap-3"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
            rows={2}
            maxLength={6000}
            placeholder="Ask Showrunner to draft, critique, research or plan…"
            className="min-h-[52px] flex-1 resize-none rounded-xl border border-[#E5E0D5] bg-[#FAF8F4] px-4 py-3 text-sm placeholder:text-[#9A9389] focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label="Send"
            className="rounded-xl bg-[#1E3A5F] p-3.5 text-white transition-colors hover:bg-[#162C49] disabled:opacity-40"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
          </button>
        </form>
        <p className="mt-2 text-[11px] text-[#9A9389]">
          Showrunner gives general information, not legal or financial advice. Changes to your story only
          happen when you click Apply or approve a draft.
        </p>
      </div>
    </section>
  );
}
