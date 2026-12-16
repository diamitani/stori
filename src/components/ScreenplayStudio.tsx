import React, { useState } from 'react';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { storiApi } from '../lib/api';
import type {
  ScreenplayBlock,
  ScreenplayBlockType,
  ScreenplayScene,
  StagedDraftApproval,
  StoryProject,
} from '../types/stori';

interface ScreenplayStudioProps {
  project: StoryProject;
  authToken: string | null;
  onChangeProject: (updater: (prev: StoryProject) => StoryProject) => void;
  onStageApproval: (approval: StagedDraftApproval) => void;
  onNotify: (msg: string) => void;
}

const BLOCK_TYPES: { type: ScreenplayBlockType; label: string }[] = [
  { type: 'slugline', label: 'Scene Heading' },
  { type: 'action', label: 'Action' },
  { type: 'character', label: 'Character' },
  { type: 'parenthetical', label: 'Parenthetical' },
  { type: 'dialogue', label: 'Dialogue' },
  { type: 'transition', label: 'Transition' },
];

export function ScreenplayStudio({
  project,
  authToken,
  onChangeProject,
  onStageApproval,
  onNotify,
}: ScreenplayStudioProps) {
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(
    project.scenes[0]?.id || null
  );
  const [sceneGoal, setSceneGoal] = useState('');
  const [drafting, setDrafting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeScene =
    project.scenes.find((s) => s.id === selectedSceneId) || project.scenes[0] || null;

  const totalPages = project.scenes.reduce((sum, s) => sum + (s.estimatedPages || 1), 0);

  async function handleDraftScene() {
    setDrafting(true);
    setError(null);
    try {
      const nextNum = project.scenes.length + 1;
      const res = await storiApi.draftScene(
        {
          project,
          sceneNumber: nextNum,
          sceneGoal: sceneGoal.trim() || undefined,
          requireApproval: true,
        },
        authToken
      );
      if (res.approval) {
        onStageApproval(res.approval);
        setSceneGoal('');
        onNotify(`Scene ${nextNum} written and awaiting your review.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not write scene right now.');
    } finally {
      setDrafting(false);
    }
  }

  function handleAddBlankScene() {
    const nextNum = project.scenes.length + 1;
    const newScene: ScreenplayScene = {
      id: `sc_${Date.now().toString(36)}`,
      sceneNumber: nextNum,
      heading: 'INT. LOCATION - DAY',
      location: 'Location',
      timeOfDay: 'DAY',
      summary: 'New scene',
      estimatedPages: 1,
      status: 'draft',
      blocks: [
        { id: `blk_${Date.now()}_1`, type: 'slugline', text: 'INT. LOCATION - DAY' },
        { id: `blk_${Date.now()}_2`, type: 'action', text: 'Describe the opening visual moment.' },
      ],
    };
    onChangeProject((prev) => ({ ...prev, scenes: [...prev.scenes, newScene] }));
    setSelectedSceneId(newScene.id);
  }

  function updateBlock(sceneId: string, blockId: string, updates: Partial<ScreenplayBlock>) {
    onChangeProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((sc) => {
        if (sc.id !== sceneId) return sc;
        const blocks = sc.blocks.map((b) => (b.id === blockId ? { ...b, ...updates } : b));
        const firstSlug = blocks.find((b) => b.type === 'slugline');
        return {
          ...sc,
          heading: firstSlug ? firstSlug.text.toUpperCase() : sc.heading,
          blocks,
        };
      }),
    }));
  }

  function addBlock(sceneId: string, type: ScreenplayBlockType) {
    const defaultText: Record<ScreenplayBlockType, string> = {
      slugline: 'INT. NEW LOCATION - NIGHT',
      action: 'Action description in crisp present tense.',
      character: project.characters[0]?.name.toUpperCase() || 'PROTAGONIST',
      parenthetical: '(quietly)',
      dialogue: 'Spoken line of dialogue.',
      transition: 'CUT TO:',
    };
    onChangeProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((sc) =>
        sc.id === sceneId
          ? {
              ...sc,
              blocks: [
                ...sc.blocks,
                { id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, type, text: defaultText[type] },
              ],
            }
          : sc
      ),
    }));
  }

  function removeBlock(sceneId: string, blockId: string) {
    onChangeProject((prev) => ({
      ...prev,
      scenes: prev.scenes.map((sc) =>
        sc.id === sceneId
          ? { ...sc, blocks: sc.blocks.filter((b) => b.id !== blockId) }
          : sc
      ),
    }));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E0D5] pb-5">
        <div>
          <h2 className="font-editorial text-3xl font-semibold tracking-tight text-[#181715]">
            Screenplay Room
          </h2>
          <p className="mt-1 text-xs text-[#5C5852] tabular-nums">
            {project.scenes.length} scenes · {totalPages.toFixed(1)} formatted pages · ~
            {Math.max(1, Math.round(totalPages))} min estimated runtime
          </p>
        </div>

        <button
          type="button"
          onClick={handleAddBlankScene}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D8D1C4] bg-white px-4 py-2 text-xs font-medium text-[#181715] hover:bg-[#FAF8F4]"
        >
          <Plus className="h-3.5 w-3.5" />
          New Blank Scene
        </button>
      </div>

      {/* Scene Generator Bar */}
      <div className="rounded-xl border border-[#E5E0D5] bg-white p-5">
        <label className="block text-xs font-medium text-[#181715]">
          Direct the Next Scene (optional beat or dramatic turn)
        </label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={sceneGoal}
            onChange={(e) => setSceneGoal(e.target.value)}
            placeholder="e.g. Clara confronts the port commissioner inside the archive during the blackout..."
            className="flex-1 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
          />
          <button
            type="button"
            disabled={drafting}
            onClick={handleDraftScene}
            className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#162C49] disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${drafting ? 'animate-spin' : ''}`} />
            {drafting ? 'Writing Scene...' : `Write Scene ${project.scenes.length + 1}`}
          </button>
        </div>
        {error && <p className="mt-2 text-xs text-[#9E2A2B]">{error}</p>}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Scene Breakdown Index */}
        <div className="space-y-2.5 lg:col-span-4">
          <h3 className="text-xs font-semibold text-[#5C5852]">Scene Breakdown</h3>
          {project.scenes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D8D1C4] bg-[#F2EFE9]/50 p-6 text-center text-xs text-[#5C5852]">
              No scenes formatted yet. Write Scene 1 above to start your script.
            </div>
          ) : (
            project.scenes.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => setSelectedSceneId(sc.id)}
                className={`w-full rounded-xl border p-4 text-left transition-colors ${
                  activeScene?.id === sc.id
                    ? 'border-[#1E3A5F] bg-white'
                    : 'border-[#E5E0D5] bg-[#FAF8F4] hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between text-xs text-[#5C5852] tabular-nums">
                  <span>Scene {sc.sceneNumber}</span>
                  <span>{sc.estimatedPages} pp</span>
                </div>
                <p className="mt-1 font-script text-xs font-semibold uppercase text-[#181715]">
                  {sc.heading}
                </p>
                <p className="mt-1 line-clamp-2 text-xs text-[#5C5852]">{sc.summary}</p>
              </button>
            ))
          )}
        </div>

        {/* Authentic Industry Script Page */}
        <div className="lg:col-span-8">
          {activeScene ? (
            <div className="rounded-xl border border-[#E5E0D5] bg-white p-6 shadow-xs sm:p-10">
              <div className="mb-6 flex items-center justify-between border-b border-[#E5E0D5] pb-4">
                <span className="font-script text-xs text-[#5C5852] tabular-nums">
                  SCENE {activeScene.sceneNumber} · {activeScene.timeOfDay} ·{' '}
                  {activeScene.estimatedPages} PAGES
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeProject((prev) => ({
                      ...prev,
                      scenes: prev.scenes
                        .filter((s) => s.id !== activeScene.id)
                        .map((s, idx) => ({ ...s, sceneNumber: idx + 1 })),
                    }))
                  }
                  className="text-xs text-[#5C5852] hover:text-[#9E2A2B]"
                >
                  Delete Scene
                </button>
              </div>

              <div className="space-y-3 font-script text-[13px] leading-relaxed text-[#181715]">
                {activeScene.blocks.map((block) => (
                  <div
                    key={block.id}
                    className="group relative flex items-start gap-2 rounded-md px-2 py-1 hover:bg-[#FAF8F4]"
                  >
                    <div
                      className={`flex-1 ${
                        block.type === 'slugline'
                          ? 'pt-2 font-semibold uppercase'
                          : block.type === 'character'
                          ? 'pl-[28%] pt-2 uppercase'
                          : block.type === 'parenthetical'
                          ? 'pl-[22%] text-[#5C5852]'
                          : block.type === 'dialogue'
                          ? 'pl-[16%] pr-[14%]'
                          : block.type === 'transition'
                          ? 'pt-2 text-right uppercase'
                          : ''
                      }`}
                    >
                      <textarea
                        rows={block.text.length > 90 ? 3 : 1}
                        value={block.text}
                        onChange={(e) =>
                          updateBlock(activeScene.id, block.id, { text: e.target.value })
                        }
                        className={`w-full resize-none bg-transparent focus:outline-none ${
                          block.type === 'slugline' ||
                          block.type === 'character' ||
                          block.type === 'transition'
                            ? 'uppercase'
                            : ''
                        } ${block.type === 'transition' ? 'text-right' : ''}`}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => removeBlock(activeScene.id, block.id)}
                      aria-label="Remove script line"
                      className="opacity-0 transition-opacity group-hover:opacity-100 text-[#9A9389] hover:text-[#9E2A2B]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Add Element Bar */}
              <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-[#E5E0D5] pt-5">
                <span className="mr-1 text-xs font-medium text-[#5C5852]">Insert line:</span>
                {BLOCK_TYPES.map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => addBlock(activeScene.id, item.type)}
                    className="whitespace-nowrap rounded-md border border-[#E5E0D5] bg-[#FAF8F4] px-2.5 py-1 text-xs font-medium text-[#181715] hover:bg-[#F2EFE9]"
                  >
                    + {item.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex min-h-[360px] flex-col items-center justify-center rounded-xl border border-[#E5E0D5] bg-white p-10 text-center">
              <h3 className="font-editorial text-2xl font-semibold text-[#181715]">
                Ready for Scene 1
              </h3>
              <p className="mt-2 max-w-md text-sm text-[#5C5852]">
                Generate an industry-formatted scene grounded in your story outline and character
                voices.
              </p>
              <button
                type="button"
                disabled={drafting}
                onClick={handleDraftScene}
                className="mt-6 whitespace-nowrap rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#162C49]"
              >
                Write Opening Scene
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
