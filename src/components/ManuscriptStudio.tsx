import React, { useState } from 'react';
import { BookOpen, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { storiApi } from '../lib/api';
import type {
  Chapter,
  OutlineBeat,
  StagedDraftApproval,
  StoryProject,
} from '../types/stori';
import { CoverStudio } from './CoverStudio';

interface ManuscriptStudioProps {
  project: StoryProject;
  authToken: string | null;
  onChangeProject: (updater: (prev: StoryProject) => StoryProject) => void;
  onStageApproval: (approval: StagedDraftApproval) => void;
  onNotify: (msg: string) => void;
}

const GENRE_OPTIONS = [
  'Literary Mystery & Prestige Drama',
  'Neo-Noir Thriller',
  'Speculative Sci-Fi',
  'Historical Fiction',
  'Contemporary Romance',
  'Psychological Suspense',
  'Coming-of-Age Drama',
];

function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

export function ManuscriptStudio({
  project,
  authToken,
  onChangeProject,
  onStageApproval,
  onNotify,
}: ManuscriptStudioProps) {
  const [subTab, setSubTab] = useState<'draft' | 'outline' | 'cover'>('draft');
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(
    project.chapters[0]?.id || null
  );
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeChapter =
    project.chapters.find((c) => c.id === selectedChapterId) || project.chapters[0] || null;

  const totalWords = project.chapters.reduce((sum, ch) => sum + countWords(ch.content), 0);
  const readingMinutes = Math.max(1, Math.round(totalWords / 240));

  async function handleGenerateBlueprint() {
    if (!project.premise.trim()) {
      setError('Share a brief story idea or premise first.');
      return;
    }
    setBusyAction('blueprint');
    setError(null);
    try {
      const data = await storiApi.generateArchitecture(
        {
          premise: project.premise,
          genre: project.genre,
          tone: project.tone,
          primaryFormat: project.primaryFormat,
        },
        authToken
      );
      onChangeProject((prev) => ({
        ...prev,
        title: data.title || prev.title,
        logline: data.logline,
        synopsis: data.synopsis,
        themes: data.themes || [],
        outline: data.outline || [],
      }));
      onNotify('Logline, synopsis, and three-act outline generated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate outline.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRunFullStarter() {
    if (!project.premise.trim()) {
      setError('Share a brief story idea or premise first.');
      return;
    }
    setBusyAction('starter');
    setError(null);
    try {
      const arch = await storiApi.generateArchitecture(
        {
          premise: project.premise,
          genre: project.genre,
          tone: project.tone,
          primaryFormat: project.primaryFormat,
        },
        authToken
      );

      let workingProject: StoryProject = {
        ...project,
        title: arch.title || project.title,
        logline: arch.logline,
        synopsis: arch.synopsis,
        themes: arch.themes || [],
        outline: arch.outline || [],
      };
      onChangeProject(() => workingProject);

      const castRes = await storiApi.generateCharacters(workingProject, authToken);
      workingProject = {
        ...workingProject,
        characters: castRes.characters,
      };
      onChangeProject(() => workingProject);

      const firstBeat = workingProject.outline[0];
      const chRes = await storiApi.draftChapter(
        {
          project: workingProject,
          chapterNumber: workingProject.chapters.length + 1,
          beatHint: firstBeat ? `${firstBeat.title}: ${firstBeat.summary}` : undefined,
          requireApproval: true,
        },
        authToken
      );

      if (chRes.approval) {
        onStageApproval(chRes.approval);
        onNotify('Outline and cast ready — Chapter 1 is waiting for your review.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete story build.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDraftChapter(beat?: OutlineBeat) {
    setBusyAction('chapter');
    setError(null);
    try {
      const nextNum = project.chapters.length + 1;
      const targetBeat = beat || project.outline[nextNum - 1];
      const res = await storiApi.draftChapter(
        {
          project,
          chapterNumber: nextNum,
          beatHint: targetBeat ? `${targetBeat.title}: ${targetBeat.summary}` : undefined,
          requireApproval: true,
        },
        authToken
      );
      if (res.approval) {
        onStageApproval(res.approval);
        onNotify(`Chapter ${nextNum} drafted and ready for your review.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to draft chapter.');
    } finally {
      setBusyAction(null);
    }
  }

  function handleAddBlankChapter() {
    const nextNum = project.chapters.length + 1;
    const blank: Chapter = {
      id: `ch_${Date.now().toString(36)}`,
      number: nextNum,
      title: `Chapter ${nextNum}`,
      summary: '',
      content: '',
      status: 'draft',
    };
    onChangeProject((prev) => ({
      ...prev,
      chapters: [...prev.chapters, blank],
    }));
    setSelectedChapterId(blank.id);
  }

  function handleUpdateChapter(id: string, updates: Partial<Chapter>) {
    onChangeProject((prev) => ({
      ...prev,
      chapters: prev.chapters.map((ch) => (ch.id === id ? { ...ch, ...updates } : ch)),
    }));
  }

  function handleDeleteChapter(id: string) {
    onChangeProject((prev) => ({
      ...prev,
      chapters: prev.chapters
        .filter((ch) => ch.id !== id)
        .map((ch, idx) => ({ ...ch, number: idx + 1 })),
    }));
  }

  function handleAddBeat() {
    const newBeat: OutlineBeat = {
      id: `beat_${Date.now().toString(36)}`,
      act: project.outline.length < 2 ? 'Act I' : project.outline.length < 4 ? 'Act II' : 'Act III',
      title: 'New Story Beat',
      summary: '',
      stakes: '',
    };
    onChangeProject((prev) => ({ ...prev, outline: [...prev.outline, newBeat] }));
  }

  return (
    <div className="space-y-8">
      {/* Story Header & Sub-Navigation */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E0D5] pb-5">
        <div className="min-w-0 flex-1">
          <input
            type="text"
            value={project.title}
            onChange={(e) => onChangeProject((prev) => ({ ...prev, title: e.target.value }))}
            aria-label="Story title"
            className="w-full bg-transparent font-editorial text-3xl font-semibold tracking-tight text-[#181715] focus:outline-none"
          />
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#5C5852] tabular-nums">
            <span>{project.genre}</span>
            <span aria-hidden="true">·</span>
            <span>{project.chapters.length} chapters</span>
            <span aria-hidden="true">·</span>
            <span>{totalWords.toLocaleString()} words</span>
            <span aria-hidden="true">·</span>
            <span>~{readingMinutes} min read</span>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[#F2EFE9] p-1">
          {(
            [
              ['draft', 'Manuscript'],
              ['outline', 'Premise & Outline'],
              ['cover', 'Cover Art'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                subTab === id
                  ? 'bg-white text-[#181715] shadow-xs'
                  : 'text-[#5C5852] hover:text-[#181715]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Story Idea Composer Card */}
      <div className="rounded-xl border border-[#E5E0D5] bg-white p-6">
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <label className="block text-xs font-medium text-[#181715]">
              Your Story Idea or Premise
            </label>
            <textarea
              rows={2}
              value={project.premise}
              onChange={(e) => onChangeProject((prev) => ({ ...prev, premise: e.target.value }))}
              placeholder="Describe your idea, main character dilemma, setting, or spark..."
              className="mt-1.5 w-full rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-3.5 py-2.5 text-sm leading-relaxed text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:col-span-4 lg:grid-cols-1">
            <div>
              <label className="block text-xs font-medium text-[#181715]">Genre</label>
              <select
                value={project.genre}
                onChange={(e) => onChangeProject((prev) => ({ ...prev, genre: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-3 py-2 text-xs text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
              >
                {!GENRE_OPTIONS.includes(project.genre) && (
                  <option value={project.genre}>{project.genre}</option>
                )}
                {GENRE_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#181715]">Tone &amp; Atmosphere</label>
              <input
                type="text"
                value={project.tone}
                onChange={(e) => onChangeProject((prev) => ({ ...prev, tone: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-3 py-2 text-xs text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={handleRunFullStarter}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#1E3A5F] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#162C49] disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${busyAction === 'starter' ? 'animate-spin' : ''}`} />
            {busyAction === 'starter'
              ? 'Building Outline, Cast & Chapter 1...'
              : 'Build Logline, Cast & Chapter 1'}
          </button>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={handleGenerateBlueprint}
            className="whitespace-nowrap rounded-lg border border-[#D8D1C4] bg-white px-4 py-2 text-sm font-medium text-[#181715] transition-colors hover:bg-[#FAF8F4] disabled:opacity-60"
          >
            {busyAction === 'blueprint' ? 'Shaping Outline...' : 'Refresh Logline & Outline'}
          </button>
        </div>
        {error && <p className="mt-3 text-xs text-[#9E2A2B]">{error}</p>}
      </div>

      {/* Sub-Tab 1: Manuscript Chapters */}
      {subTab === 'draft' && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Chapter List */}
          <div className="space-y-3 lg:col-span-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#181715]">Chapters</h3>
              <button
                type="button"
                onClick={handleAddBlankChapter}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A5F] hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Blank
              </button>
            </div>

            {project.chapters.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D8D1C4] bg-[#F2EFE9]/50 p-5 text-center">
                <BookOpen className="mx-auto h-5 w-5 text-[#5C5852]" />
                <p className="mt-2 text-sm font-medium text-[#181715]">No chapters yet</p>
                <p className="mt-1 text-xs text-[#5C5852]">
                  Draft your opening chapter automatically or start writing from scratch.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {project.chapters.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setSelectedChapterId(ch.id)}
                    className={`w-full rounded-xl border p-4 text-left transition-colors ${
                      activeChapter?.id === ch.id
                        ? 'border-[#1E3A5F] bg-white'
                        : 'border-[#E5E0D5] bg-[#FAF8F4] hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-[#5C5852] tabular-nums">
                      <span>Chapter {ch.number}</span>
                      <span>{countWords(ch.content).toLocaleString()} words</span>
                    </div>
                    <p className="mt-1 truncate font-editorial text-base font-semibold text-[#181715]">
                      {ch.title}
                    </p>
                    {ch.summary && (
                      <p className="mt-1 line-clamp-2 text-xs text-[#5C5852]">{ch.summary}</p>
                    )}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => handleDraftChapter()}
              className="flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#1E3A5F] bg-white px-4 py-2.5 text-sm font-medium text-[#1E3A5F] transition-colors hover:bg-[#1E3A5F]/5 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${busyAction === 'chapter' ? 'animate-spin' : ''}`} />
              {busyAction === 'chapter'
                ? `Drafting Chapter ${project.chapters.length + 1}...`
                : `Draft Chapter ${project.chapters.length + 1}`}
            </button>
          </div>

          {/* Active Chapter Paper Editor */}
          <div className="lg:col-span-8">
            {activeChapter ? (
              <div className="rounded-xl border border-[#E5E0D5] bg-white p-6 sm:p-10">
                <div className="flex items-start justify-between gap-4 border-b border-[#E5E0D5] pb-4">
                  <div className="flex-1">
                    <p className="text-xs text-[#5C5852] tabular-nums">
                      Chapter {activeChapter.number} ·{' '}
                      {activeChapter.status === 'approved' ? 'Approved' : 'In Progress'}
                    </p>
                    <input
                      type="text"
                      value={activeChapter.title}
                      onChange={(e) =>
                        handleUpdateChapter(activeChapter.id, { title: e.target.value })
                      }
                      className="mt-1 w-full bg-transparent font-editorial text-2xl font-semibold text-[#181715] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteChapter(activeChapter.id)}
                    aria-label="Delete chapter"
                    className="rounded-lg p-2 text-[#5C5852] transition-colors hover:bg-[#FAF8F4] hover:text-[#9E2A2B]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <textarea
                  rows={18}
                  value={activeChapter.content}
                  onChange={(e) =>
                    handleUpdateChapter(activeChapter.id, { content: e.target.value })
                  }
                  placeholder="Begin writing your chapter here..."
                  className="mt-6 w-full resize-y bg-transparent font-editorial text-base leading-[1.85] text-[#181715] placeholder:text-[#9A9389] focus:outline-none"
                />
              </div>
            ) : (
              <div className="flex min-h-[360px] flex-col items-center justify-center rounded-xl border border-[#E5E0D5] bg-white p-10 text-center">
                <h3 className="font-editorial text-2xl font-semibold text-[#181715]">
                  Your manuscript page awaits
                </h3>
                <p className="mt-2 max-w-md text-sm text-[#5C5852]">
                  Draft Chapter 1 with your story team—you will review and approve every draft
                  before it joins your book.
                </p>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => handleDraftChapter()}
                  className="mt-6 whitespace-nowrap rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#162C49]"
                >
                  Draft Opening Chapter
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-Tab 2: Logline, Synopsis & Three-Act Outline */}
      {subTab === 'outline' && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-[#E5E0D5] bg-white p-6">
              <label className="block text-xs font-medium text-[#5C5852]">Logline</label>
              <textarea
                rows={4}
                value={project.logline}
                onChange={(e) => onChangeProject((prev) => ({ ...prev, logline: e.target.value }))}
                placeholder="A crisp 1–2 sentence hook capturing protagonist, conflict, and stakes..."
                className="mt-2 w-full rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] p-3.5 font-editorial text-base leading-relaxed text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>

            <div className="rounded-xl border border-[#E5E0D5] bg-white p-6">
              <label className="block text-xs font-medium text-[#5C5852]">Synopsis</label>
              <textarea
                rows={4}
                value={project.synopsis}
                onChange={(e) => onChangeProject((prev) => ({ ...prev, synopsis: e.target.value }))}
                placeholder="High-level narrative arc from opening image to climax..."
                className="mt-2 w-full rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] p-3.5 text-sm leading-relaxed text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E0D5] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#E5E0D5] pb-4">
              <div>
                <h3 className="font-editorial text-xl font-semibold text-[#181715]">
                  Three-Act Outline
                </h3>
                <p className="text-xs text-[#5C5852]">
                  Edit beats freely or draft a full chapter directly from any turning point.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddBeat}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D8D1C4] bg-white px-3.5 py-2 text-xs font-medium text-[#181715] hover:bg-[#FAF8F4]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Beat
              </button>
            </div>

            {project.outline.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#5C5852]">
                Generate your story outline above to map out Acts I, II, and III.
              </p>
            ) : (
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                {project.outline.map((beat, idx) => (
                  <div
                    key={beat.id}
                    className="flex flex-col justify-between rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] p-5"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#5C5852]">
                        <span className="font-mono tabular-nums">
                          {String(idx + 1).padStart(2, '0')} · {beat.act}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeProject((prev) => ({
                              ...prev,
                              outline: prev.outline.filter((b) => b.id !== beat.id),
                            }))
                          }
                          className="text-[#5C5852] hover:text-[#9E2A2B]"
                        >
                          Remove
                        </button>
                      </div>
                      <input
                        type="text"
                        value={beat.title}
                        onChange={(e) =>
                          onChangeProject((prev) => ({
                            ...prev,
                            outline: prev.outline.map((b) =>
                              b.id === beat.id ? { ...b, title: e.target.value } : b
                            ),
                          }))
                        }
                        className="w-full bg-transparent font-editorial text-lg font-semibold text-[#181715] focus:outline-none"
                      />
                      <textarea
                        rows={2}
                        value={beat.summary}
                        onChange={(e) =>
                          onChangeProject((prev) => ({
                            ...prev,
                            outline: prev.outline.map((b) =>
                              b.id === beat.id ? { ...b, summary: e.target.value } : b
                            ),
                          }))
                        }
                        className="w-full rounded-md border border-[#E5E0D5] bg-white p-2.5 text-xs leading-relaxed text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
                      />
                      <p className="text-xs text-[#5C5852]">
                        <span className="font-medium text-[#181715]">Stakes:</span> {beat.stakes}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#E5E0D5]">
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => handleDraftChapter(beat)}
                        className="text-xs font-medium text-[#1E3A5F] hover:underline disabled:opacity-50"
                      >
                        Draft Chapter from This Beat
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-Tab 3: Cover Art Studio */}
      {subTab === 'cover' && (
        <CoverStudio
          project={project}
          authToken={authToken}
          onUpdateCover={(coverArt) => onChangeProject((prev) => ({ ...prev, coverArt }))}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
