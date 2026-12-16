import React, { useEffect, useState } from 'react';
import { Check, RefreshCw } from 'lucide-react';
import { storiApi } from '../lib/api';
import type {
  ProductionPlan,
  SagAftraRepository,
  StagedDraftApproval,
  StoryProject,
} from '../types/stori';

interface ProductionStudioProps {
  project: StoryProject;
  authToken: string | null;
  onChangeProject: (updater: (prev: StoryProject) => StoryProject) => void;
  onStageApproval: (approval: StagedDraftApproval) => void;
  onNotify: (msg: string) => void;
}

export function ProductionStudio({
  project,
  authToken,
  onChangeProject,
  onStageApproval,
  onNotify,
}: ProductionStudioProps) {
  const [repo, setRepo] = useState<SagAftraRepository | null>(null);
  const [refTab, setRefTab] = useState<'agreements' | 'ai-rights' | 'checklist'>('agreements');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const plan = project.productionPlan;

  useEffect(() => {
    storiApi
      .getSagAftraRepository()
      .then(setRepo)
      .catch(() => {
        // Non-blocking fallback
      });
  }, []);

  async function recalculatePlan(updates: Partial<ProductionPlan>) {
    const nextPlan: ProductionPlan = { ...plan, ...updates };
    onChangeProject((prev) => ({ ...prev, productionPlan: nextPlan }));

    try {
      const res = await storiApi.classifySagAftra({
        totalBudget: nextPlan.totalBudget,
        estimatedRuntimeMinutes: nextPlan.estimatedRuntimeMinutes,
        distributionType: nextPlan.distributionType,
        shootDays: nextPlan.shootDays,
        principalCastCount: nextPlan.principalCastCount,
      });
      onChangeProject((prev) => ({
        ...prev,
        productionPlan: {
          ...prev.productionPlan,
          recommendedAgreementId: res.agreement.id,
          recommendedAgreementName: res.agreement.name,
          estimatedCastScaleTotal: res.estimatedCastScaleTotal,
          estimatedPensionHealth: res.estimatedPensionHealth,
        },
      }));
    } catch {
      // Keep user inputs smoothly editable even if transient network error occurs
    }
  }

  async function handleGeneratePacket() {
    setGenerating(true);
    setError(null);
    try {
      const res = await storiApi.generateProductionPlan(
        {
          project,
          requireApproval: true,
        },
        authToken
      );
      if (res.approval) {
        onStageApproval(res.approval);
        onNotify('Development plan & SAG-AFTRA checklist ready for your review.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to build development plan.');
    } finally {
      setGenerating(false);
    }
  }

  function toggleChecklistItem(id: string) {
    onChangeProject((prev) => ({
      ...prev,
      productionPlan: {
        ...prev.productionPlan,
        aiConsentChecklist: prev.productionPlan.aiConsentChecklist.map((item) =>
          item.id === id ? { ...item, completed: !item.completed } : item
        ),
      },
    }));
  }

  const totalCastEstimate = plan.estimatedCastScaleTotal + plan.estimatedPensionHealth;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E0D5] pb-5">
        <div>
          <h2 className="font-editorial text-3xl font-semibold tracking-tight text-[#181715]">
            Production &amp; SAG-AFTRA Plan
          </h2>
          <p className="mt-1 text-xs text-[#5C5852]">
            Estimate agreement tiers, principal cast scale, Pension &amp; Health, and AI Digital
            Replica consent requirements.
          </p>
        </div>

        <button
          type="button"
          disabled={generating}
          onClick={handleGeneratePacket}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#162C49] disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />
          {generating ? 'Drafting Production Plan...' : 'Generate Development Plan'}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-[#9E2A2B]/30 bg-[#9E2A2B]/5 px-4 py-2.5 text-xs text-[#9E2A2B]">
          {error}
        </div>
      )}

      {/* Interactive Calculator & Matched Agreement Summary */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-xl border border-[#E5E0D5] bg-white p-6 lg:col-span-6">
          <h3 className="font-editorial text-lg font-semibold text-[#181715]">
            Production Scope Estimator
          </h3>

          <div>
            <label className="block text-xs font-medium text-[#5C5852]">Release Path</label>
            <div className="mt-1.5 flex rounded-lg bg-[#F2EFE9] p-1">
              <button
                type="button"
                onClick={() => recalculatePlan({ distributionType: 'theatrical' })}
                className={`flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  plan.distributionType === 'theatrical'
                    ? 'bg-white text-[#181715] shadow-xs'
                    : 'text-[#5C5852]'
                }`}
              >
                Theatrical / Festival Film
              </button>
              <button
                type="button"
                onClick={() => recalculatePlan({ distributionType: 'new-media' })}
                className={`flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  plan.distributionType === 'new-media'
                    ? 'bg-white text-[#181715] shadow-xs'
                    : 'text-[#5C5852]'
                }`}
              >
                Streaming / New Media
              </button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#5C5852]">
                Total Budget (USD)
              </label>
              <input
                type="number"
                min={5000}
                max={10000000}
                step={5000}
                value={plan.totalBudget}
                onChange={(e) => recalculatePlan({ totalBudget: Number(e.target.value) || 0 })}
                className="mt-1 w-full rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-3 py-2 font-mono text-sm text-[#181715] tabular-nums focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C5852]">
                Estimated Runtime (min)
              </label>
              <input
                type="number"
                min={5}
                max={240}
                value={plan.estimatedRuntimeMinutes}
                onChange={(e) =>
                  recalculatePlan({ estimatedRuntimeMinutes: Number(e.target.value) || 90 })
                }
                className="mt-1 w-full rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-3 py-2 font-mono text-sm text-[#181715] tabular-nums focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C5852]">Shoot Days</label>
              <input
                type="number"
                min={1}
                max={90}
                value={plan.shootDays}
                onChange={(e) => recalculatePlan({ shootDays: Number(e.target.value) || 1 })}
                className="mt-1 w-full rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-3 py-2 font-mono text-sm text-[#181715] tabular-nums focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5C5852]">Principal Cast</label>
              <input
                type="number"
                min={1}
                max={30}
                value={plan.principalCastCount}
                onChange={(e) =>
                  recalculatePlan({ principalCastCount: Number(e.target.value) || 1 })
                }
                className="mt-1 w-full rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-3 py-2 font-mono text-sm text-[#181715] tabular-nums focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Matched Tier Result */}
        <div className="flex flex-col justify-between rounded-xl border border-[#E5E0D5] bg-[#181715] p-6 text-[#FAF8F4] lg:col-span-6">
          <div>
            <p className="text-xs text-[#C8C0B4]">Recommended SAG-AFTRA Tier</p>
            <h3 className="mt-1.5 font-editorial text-2xl font-semibold text-white">
              {plan.recommendedAgreementName}
            </h3>

            <div className="mt-6 grid grid-cols-3 gap-4 border-t border-white/15 pt-5 tabular-nums">
              <div>
                <p className="text-xs text-[#C8C0B4]">Cast Minimums</p>
                <p className="mt-1 font-mono text-lg font-semibold text-white">
                  ${plan.estimatedCastScaleTotal.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#C8C0B4]">Est. P&amp;H (~22%)</p>
                <p className="mt-1 font-mono text-lg font-semibold text-white">
                  ${plan.estimatedPensionHealth.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#C8C0B4]">Combined Total</p>
                <p className="mt-1 font-mono text-lg font-semibold text-white">
                  ${totalCastEstimate.toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          <p className="mt-6 text-xs leading-relaxed text-[#C8C0B4]">
            Estimates reflect published SAG-AFTRA reference scale floors for planning. Always verify
            exact signatory rates with the SAG-AFTRA Signatories Department prior to filming.
          </p>
        </div>
      </div>

      {/* Generated Executive Plan & AI Consent Checklist */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-5 rounded-xl border border-[#E5E0D5] bg-white p-6 lg:col-span-7">
          <h3 className="font-editorial text-xl font-semibold text-[#181715]">
            Executive Development Plan
          </h3>
          {plan.executiveSummary ? (
            <p className="whitespace-pre-line text-sm leading-relaxed text-[#181715]">
              {plan.executiveSummary}
            </p>
          ) : (
            <p className="text-sm text-[#5C5852]">
              Click “Generate Development Plan” above to compile an executive strategy and shoot
              schedule tailored to your script and budget.
            </p>
          )}

          {plan.scheduleMilestones.length > 0 && (
            <div className="border-t border-[#E5E0D5] pt-5">
              <h4 className="text-xs font-semibold text-[#5C5852]">Schedule Milestones</h4>
              <div className="mt-3 space-y-2.5">
                {plan.scheduleMilestones.map((m, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col justify-between gap-1 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-4 py-3 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#181715]">{m.phase}</p>
                      <p className="text-xs text-[#5C5852]">{m.focus}</p>
                    </div>
                    <span className="shrink-0 font-mono text-xs text-[#5C5852] tabular-nums">
                      {m.duration}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#E5E0D5] bg-white p-6 lg:col-span-5">
          <h3 className="font-editorial text-xl font-semibold text-[#181715]">
            AI &amp; Digital Replica Consent Checklist
          </h3>
          <p className="mt-1 text-xs text-[#5C5852]">
            Track performer-first consent safeguards before principal photography or post-production.
          </p>

          <div className="mt-4 space-y-3">
            {plan.aiConsentChecklist.length === 0 ? (
              <p className="text-xs text-[#5C5852]">
                Generate your development plan to load the full compliance checklist.
              </p>
            ) : (
              plan.aiConsentChecklist.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleChecklistItem(item.id)}
                  className="flex w-full items-start gap-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] p-3.5 text-left transition-colors hover:bg-white"
                >
                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      item.completed
                        ? 'border-[#1E6B45] bg-[#1E6B45] text-white'
                        : 'border-[#BDB4A3] bg-white'
                    }`}
                  >
                    {item.completed && <Check className="h-3 w-3" />}
                  </span>
                  <div>
                    <p
                      className={`text-xs font-semibold ${
                        item.completed ? 'text-[#5C5852] line-through' : 'text-[#181715]'
                      }`}
                    >
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[#5C5852]">{item.requirement}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* SAG-AFTRA Reference Library Browser */}
      {repo && (
        <div className="rounded-xl border border-[#E5E0D5] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E0D5] pb-4">
            <div>
              <h3 className="font-editorial text-xl font-semibold text-[#181715]">
                SAG-AFTRA Reference Library
              </h3>
              <p className="text-xs text-[#5C5852]">
                Built-in production guidelines, Low Budget &amp; New Media thresholds, and AI rider
                rules.
              </p>
            </div>
            <div className="flex gap-1 rounded-lg bg-[#F2EFE9] p-1">
              {(
                [
                  ['agreements', 'Agreements & Tiers'],
                  ['ai-rights', 'AI & Digital Replicas'],
                  ['checklist', 'Signatory Paperwork'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setRefTab(id)}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    refTab === id ? 'bg-white text-[#181715] shadow-xs' : 'text-[#5C5852]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {refTab === 'agreements' && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E0D5] text-[#5C5852]">
                  <tr>
                    <th className="py-2.5 pr-4 font-medium">Agreement</th>
                    <th className="py-2.5 pr-4 font-medium">Budget Ceiling</th>
                    <th className="py-2.5 pr-4 font-medium">Reference Scale</th>
                    <th className="py-2.5 font-medium">Key Scope</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D5] text-[#181715]">
                  {repo.agreements.map((ag) => (
                    <tr key={ag.id} className="hover:bg-[#FAF8F4]">
                      <td className="py-3 pr-4 font-medium">{ag.name}</td>
                      <td className="py-3 pr-4 font-mono tabular-nums">
                        ${ag.maxBudget.toLocaleString()}
                      </td>
                      <td className="py-3 pr-4 font-mono tabular-nums">
                        {ag.dayRate > 0 ? `$${ag.dayRate}/day` : 'Negotiable'}
                      </td>
                      <td className="py-3 text-[#5C5852]">{ag.distributionScope}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {refTab === 'ai-rights' && (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {repo.aiConsentGuidelines.map((g) => (
                <div key={g.id} className="rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] p-4">
                  <p className="text-[11px] font-medium text-[#5C5852]">{g.category}</p>
                  <p className="mt-1 font-editorial text-base font-semibold text-[#181715]">
                    {g.title}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#5C5852]">{g.rule}</p>
                </div>
              ))}
            </div>
          )}

          {refTab === 'checklist' && (
            <ul className="mt-4 space-y-2.5 text-sm text-[#181715]">
              {repo.signatoryChecklist.map((step, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="font-mono text-xs text-[#5C5852] tabular-nums">
                    {String(i + 1).padStart(2, '0')}.
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
