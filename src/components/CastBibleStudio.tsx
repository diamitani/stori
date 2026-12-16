import React, { useState } from 'react';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { storiApi } from '../lib/api';
import type { CastingTier, CharacterProfile, StoryProject } from '../types/stori';

interface CastBibleStudioProps {
  project: StoryProject;
  authToken: string | null;
  onChangeProject: (updater: (prev: StoryProject) => StoryProject) => void;
  onNotify: (msg: string) => void;
}

const CASTING_TIERS: CastingTier[] = [
  'Principal Lead',
  'Supporting Principal',
  'Day Player',
  'Recurring Guest',
];

export function CastBibleStudio({
  project,
  authToken,
  onChangeProject,
  onNotify,
}: CastBibleStudioProps) {
  const [subTab, setSubTab] = useState<'cast' | 'bible'>('cast');
  const [busy, setBusy] = useState<'cast' | 'bible' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerateCast() {
    setBusy('cast');
    setError(null);
    try {
      const res = await storiApi.generateCharacters(project, authToken);
      onChangeProject((prev) => ({ ...prev, characters: res.characters }));
      onNotify('Ensemble character dossiers generated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate character profiles.');
    } finally {
      setBusy(null);
    }
  }

  async function handleGenerateBible() {
    setBusy('bible');
    setError(null);
    try {
      const res = await storiApi.generateSeriesBible(project, authToken);
      onChangeProject((prev) => ({ ...prev, seriesBible: res.seriesBible }));
      onNotify('Series bible and worldbuilding guide updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to build series bible.');
    } finally {
      setBusy(null);
    }
  }

  function handleAddCharacter() {
    const fresh: CharacterProfile = {
      id: `char_${Date.now().toString(36)}`,
      name: 'New Character',
      role: 'Supporting Role',
      castingTier: 'Supporting Principal',
      ageRange: '30–40',
      goal: '',
      flaw: '',
      arc: '',
      voiceNotes: '',
      relationships: '',
    };
    onChangeProject((prev) => ({ ...prev, characters: [...prev.characters, fresh] }));
  }

  function updateCharacter(id: string, updates: Partial<CharacterProfile>) {
    onChangeProject((prev) => ({
      ...prev,
      characters: prev.characters.map((c) => (c.id === id ? { ...c, ...updates } : c)),
    }));
  }

  function removeCharacter(id: string) {
    onChangeProject((prev) => ({
      ...prev,
      characters: prev.characters.filter((c) => c.id !== id),
    }));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E0D5] pb-5">
        <div>
          <h2 className="font-editorial text-3xl font-semibold tracking-tight text-[#181715]">
            Cast &amp; Series Bible
          </h2>
          <p className="mt-1 text-xs text-[#5C5852] tabular-nums">
            {project.characters.length} character dossiers ·{' '}
            {project.seriesBible.keyLocations.length} key locations · Shapes every drafted scene
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[#F2EFE9] p-1">
          <button
            type="button"
            onClick={() => setSubTab('cast')}
            className={`whitespace-nowrap rounded-md px-4 py-1.5 text-xs font-medium transition-colors ${
              subTab === 'cast'
                ? 'bg-white text-[#181715] shadow-xs'
                : 'text-[#5C5852] hover:text-[#181715]'
            }`}
          >
            Character Profiles
          </button>
          <button
            type="button"
            onClick={() => setSubTab('bible')}
            className={`whitespace-nowrap rounded-md px-4 py-1.5 text-xs font-medium transition-colors ${
              subTab === 'bible'
                ? 'bg-white text-[#181715] shadow-xs'
                : 'text-[#5C5852] hover:text-[#181715]'
            }`}
          >
            Series Bible &amp; World
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-[#9E2A2B]/30 bg-[#9E2A2B]/5 px-4 py-2.5 text-xs text-[#9E2A2B]">
          {error}
        </div>
      )}

      {subTab === 'cast' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#5C5852]">
              Customize each character’s motivation, flaw, and speaking voice to keep dialogue
              sharp across chapters and scenes.
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleAddCharacter}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D8D1C4] bg-white px-4 py-2 text-xs font-medium text-[#181715] hover:bg-[#FAF8F4]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Character
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={handleGenerateCast}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-medium text-white hover:bg-[#162C49] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busy === 'cast' ? 'animate-spin' : ''}`} />
                {busy === 'cast' ? 'Building Ensemble...' : 'Generate Ensemble Cast'}
              </button>
            </div>
          </div>

          {project.characters.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D8D1C4] bg-white p-12 text-center">
              <h3 className="font-editorial text-xl font-semibold text-[#181715]">
                No characters cast yet
              </h3>
              <p className="mt-2 text-sm text-[#5C5852]">
                Generate an ensemble directly from your story premise or add your lead manually.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {project.characters.map((char) => (
                <div
                  key={char.id}
                  className="flex flex-col justify-between rounded-xl border border-[#E5E0D5] bg-white p-6"
                >
                  <div className="space-y-3.5">
                    <div className="flex items-start justify-between gap-2 border-b border-[#E5E0D5] pb-3">
                      <div className="min-w-0 flex-1">
                        <input
                          type="text"
                          value={char.name}
                          onChange={(e) => updateCharacter(char.id, { name: e.target.value })}
                          className="w-full bg-transparent font-editorial text-xl font-semibold text-[#181715] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={char.role}
                          onChange={(e) => updateCharacter(char.id, { role: e.target.value })}
                          className="mt-0.5 w-full bg-transparent text-xs text-[#5C5852] focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeCharacter(char.id)}
                        aria-label={`Remove ${char.name}`}
                        className="rounded-md p-1.5 text-[#9A9389] hover:text-[#9E2A2B]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-[#5C5852]">
                          Casting Role
                        </label>
                        <select
                          value={char.castingTier}
                          onChange={(e) =>
                            updateCharacter(char.id, {
                              castingTier: e.target.value as CastingTier,
                            })
                          }
                          className="mt-1 w-full rounded-md border border-[#E5E0D5] bg-[#FAF8F4] px-2 py-1.5 text-xs text-[#181715]"
                        >
                          {CASTING_TIERS.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#5C5852]">
                          Age Range
                        </label>
                        <input
                          type="text"
                          value={char.ageRange}
                          onChange={(e) => updateCharacter(char.id, { ageRange: e.target.value })}
                          className="mt-1 w-full rounded-md border border-[#E5E0D5] bg-[#FAF8F4] px-2.5 py-1.5 text-xs text-[#181715]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[#5C5852]">
                        Core Goal
                      </label>
                      <textarea
                        rows={2}
                        value={char.goal}
                        onChange={(e) => updateCharacter(char.id, { goal: e.target.value })}
                        className="mt-1 w-full rounded-md border border-[#E5E0D5] bg-[#FAF8F4] p-2 text-xs leading-relaxed text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[#5C5852]">
                        Internal Flaw &amp; Emotional Arc
                      </label>
                      <textarea
                        rows={2}
                        value={char.flaw}
                        onChange={(e) => updateCharacter(char.id, { flaw: e.target.value })}
                        className="mt-1 w-full rounded-md border border-[#E5E0D5] bg-[#FAF8F4] p-2 text-xs leading-relaxed text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[#5C5852]">
                        Speaking Voice &amp; Cadence
                      </label>
                      <input
                        type="text"
                        value={char.voiceNotes}
                        onChange={(e) => updateCharacter(char.id, { voiceNotes: e.target.value })}
                        className="mt-1 w-full rounded-md border border-[#E5E0D5] bg-[#FAF8F4] px-2.5 py-1.5 text-xs text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'bible' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#5C5852]">
              Define the rules of your world, recurring spaces, tonal touchstones, and multi-episode
              or multi-book arc.
            </p>
            <button
              type="button"
              disabled={busy !== null}
              onClick={handleGenerateBible}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-medium text-white hover:bg-[#162C49] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy === 'bible' ? 'animate-spin' : ''}`} />
              {busy === 'bible' ? 'Compiling Series Bible...' : 'Build Series Bible'}
            </button>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-[#E5E0D5] bg-white p-6">
              <label className="block text-xs font-semibold text-[#181715]">World Premise</label>
              <textarea
                rows={4}
                value={project.seriesBible.worldPremise}
                onChange={(e) =>
                  onChangeProject((prev) => ({
                    ...prev,
                    seriesBible: { ...prev.seriesBible, worldPremise: e.target.value },
                  }))
                }
                placeholder="Describe the setting, era, and central dramatic engine of your world..."
                className="mt-2 w-full rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] p-3 text-sm leading-relaxed text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>

            <div className="rounded-xl border border-[#E5E0D5] bg-white p-6">
              <label className="block text-xs font-semibold text-[#181715]">
                Season or Series Arc
              </label>
              <textarea
                rows={4}
                value={project.seriesBible.seasonArc}
                onChange={(e) =>
                  onChangeProject((prev) => ({
                    ...prev,
                    seriesBible: { ...prev.seriesBible, seasonArc: e.target.value },
                  }))
                }
                placeholder="How does the overarching story evolve across episodes or installments?"
                className="mt-2 w-full rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] p-3 text-sm leading-relaxed text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-[#E5E0D5] bg-white p-6 lg:col-span-5">
              <h3 className="font-editorial text-lg font-semibold text-[#181715]">World Rules</h3>
              <div className="mt-3 space-y-2.5">
                {project.seriesBible.worldRules.map((rule, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <span className="pt-2 font-mono text-xs text-[#5C5852] tabular-nums">
                      0{idx + 1}.
                    </span>
                    <input
                      type="text"
                      value={rule}
                      onChange={(e) =>
                        onChangeProject((prev) => ({
                          ...prev,
                          seriesBible: {
                            ...prev.seriesBible,
                            worldRules: prev.seriesBible.worldRules.map((r, i) =>
                              i === idx ? e.target.value : r
                            ),
                          },
                        }))
                      }
                      className="flex-1 rounded-md border border-[#E5E0D5] bg-[#FAF8F4] px-3 py-2 text-xs text-[#181715]"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    onChangeProject((prev) => ({
                      ...prev,
                      seriesBible: {
                        ...prev.seriesBible,
                        worldRules: [...prev.seriesBible.worldRules, 'New rule of the world'],
                      },
                    }))
                  }
                  className="text-xs font-medium text-[#1E3A5F] hover:underline"
                >
                  + Add World Rule
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-[#E5E0D5] bg-white p-6 lg:col-span-7">
              <h3 className="font-editorial text-lg font-semibold text-[#181715]">Key Locations</h3>
              <div className="mt-3 space-y-3">
                {project.seriesBible.keyLocations.length === 0 ? (
                  <p className="text-xs text-[#5C5852]">
                    Generate your Series Bible above to map recurring locations.
                  </p>
                ) : (
                  project.seriesBible.keyLocations.map((loc, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] p-4"
                    >
                      <p className="font-editorial text-base font-semibold text-[#181715]">
                        {loc.name}
                      </p>
                      <p className="mt-1 text-xs text-[#5C5852]">{loc.atmosphere}</p>
                      <p className="mt-1.5 text-xs text-[#181715]">
                        <span className="font-medium">Story Role:</span> {loc.dramaticPurpose}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
