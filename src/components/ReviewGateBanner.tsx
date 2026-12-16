import React, { useState } from 'react';
import { Check, RefreshCw } from 'lucide-react';
import type { Chapter, ProductionPlan, ScreenplayScene, StagedDraftApproval } from '../types/stori';

interface ReviewGateBannerProps {
  approval: StagedDraftApproval;
  isRevising: boolean;
  onApprove: () => void;
  onRevise: (notes: string) => void;
  onDismiss: () => void;
}

export function ReviewGateBanner({
  approval,
  isRevising,
  onApprove,
  onRevise,
  onDismiss,
}: ReviewGateBannerProps) {
  const [notes, setNotes] = useState('');
  const [showRevisionInput, setShowRevisionInput] = useState(false);

  const isChapter = approval.toolName === 'draft_book_chapter';
  const isScene = approval.toolName === 'format_screenplay_scene';
  const isPlan = approval.toolName === 'compile_production_packet';

  const chapter = isChapter ? (approval.payload as Chapter) : null;
  const scene = isScene ? (approval.payload as ScreenplayScene) : null;
  const plan = isPlan ? (approval.payload as ProductionPlan) : null;

  return (
    <div className="mb-6 rounded-xl border border-[#9A6316]/35 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E0D5] pb-4">
        <div>
          <p className="text-xs font-medium text-[#9A6316]">Awaiting Your Approval</p>
          <h3 className="mt-1 font-editorial text-xl font-semibold text-[#181715]">
            {approval.friendlyTitle}
          </h3>
          <p className="mt-1 text-sm text-[#5C5852]">{approval.summary}</p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-medium text-[#5C5852] hover:text-[#181715]"
        >
          Discard Draft
        </button>
      </div>

      {/* Preview Body */}
      <div className="mt-4 max-h-72 overflow-y-auto rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] p-5 text-sm leading-relaxed text-[#181715]">
        {chapter && (
          <div className="space-y-3">
            {chapter.content
              .split(/\n{2,}/)
              .slice(0, 6)
              .map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
          </div>
        )}

        {scene && (
          <div className="space-y-2.5 font-script text-xs sm:text-sm">
            {scene.blocks.slice(0, 14).map((b) => (
              <div
                key={b.id}
                className={
                  b.type === 'slugline'
                    ? 'font-semibold uppercase'
                    : b.type === 'character'
                    ? 'pl-24 uppercase'
                    : b.type === 'parenthetical'
                    ? 'pl-16 italic text-[#5C5852]'
                    : b.type === 'dialogue'
                    ? 'max-w-md pl-10'
                    : b.type === 'transition'
                    ? 'text-right uppercase'
                    : ''
                }
              >
                {b.text}
              </div>
            ))}
          </div>
        )}

        {plan && (
          <div className="space-y-3">
            <p className="font-medium text-[#181715]">
              Matched Tier: {plan.recommendedAgreementName}
            </p>
            <p className="whitespace-pre-line text-[#5C5852]">{plan.executiveSummary}</p>
            <div className="grid gap-2 pt-2 sm:grid-cols-2">
              {plan.scheduleMilestones.map((m, idx) => (
                <div key={idx} className="rounded-md border border-[#E5E0D5] bg-white p-3">
                  <p className="text-xs font-semibold text-[#181715]">
                    {m.phase} · {m.duration}
                  </p>
                  <p className="mt-1 text-xs text-[#5C5852]">{m.focus}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {showRevisionInput && (
        <div className="mt-4 space-y-2.5">
          <label className="block text-xs font-medium text-[#181715]">
            What would you like adjusted before locking this in?
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Make the dialogue sharper, slow down the opening reveal, or raise the emotional tension..."
            className="w-full rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={isRevising || !notes.trim()}
              onClick={() => onRevise(notes.trim())}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#181715] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2E2C29] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRevising ? 'animate-spin' : ''}`} />
              {isRevising ? 'Rewriting with your notes...' : 'Regenerate with Notes'}
            </button>
            <button
              type="button"
              onClick={() => setShowRevisionInput(false)}
              className="text-xs text-[#5C5852] hover:text-[#181715]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {!showRevisionInput && (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={isRevising}
            onClick={onApprove}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#162C49] disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            Approve &amp; Add to Story
          </button>
          <button
            type="button"
            disabled={isRevising}
            onClick={() => setShowRevisionInput(true)}
            className="whitespace-nowrap rounded-lg border border-[#D8D1C4] bg-white px-4 py-2.5 text-sm font-medium text-[#181715] transition-colors hover:bg-[#FAF8F4] disabled:opacity-50"
          >
            Request Revisions
          </button>
        </div>
      )}
    </div>
  );
}
