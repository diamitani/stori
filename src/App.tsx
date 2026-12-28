/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { LogOut, Plus, Trash2, User } from 'lucide-react';
import { AgentStudio } from './components/AgentStudio';
import { AuthModal } from './components/AuthModal';
import { CastBibleStudio } from './components/CastBibleStudio';
import { Dashboard } from './components/Dashboard';
import { LegalPage } from './components/LegalPage';
import { OwnerDashboard } from './components/OwnerDashboard';
import { SkillsLibrary } from './components/SkillsLibrary';
import { ExportStudio } from './components/ExportStudio';
import { ManuscriptStudio } from './components/ManuscriptStudio';
import { MarketingSite } from './components/MarketingSite';
import { ProductionStudio } from './components/ProductionStudio';
import { ResourcesHub } from './components/ResourcesHub';
import { ReviewGateBanner } from './components/ReviewGateBanner';
import { ScreenplayStudio } from './components/ScreenplayStudio';
import { WorkspaceStudio } from './components/WorkspaceStudio';
import { StoriLogo } from './components/StoriLogo';
import { createBlankProject, createSampleProjects } from './data/sampleProjects';
import { onSessionRefreshed, platformApi, refreshSession, storiApi, type SiteConfig } from './lib/api';
import type { ImportResult } from './lib/importers';
import type {
  Chapter,
  PlanTier,
  ProductionPlan,
  ProjectFormat,
  ScreenplayScene,
  StagedDraftApproval,
  StoryProject,
  UserAccount,
} from './types/stori';

type StudioTab =
  | 'home'
  | 'agent'
  | 'skills'
  | 'workspace'
  | 'manuscript'
  | 'screenplay'
  | 'cast-bible'
  | 'production'
  | 'export'
  | 'owner';
type Surface = 'marketing' | 'studio' | 'resources' | 'terms' | 'privacy';

/** Read the initial screen from the URL so /resources and /resources/<slug> links work. */
function readRoute(): { surface: Surface; slug: string | null } {
  if (typeof window === 'undefined') return { surface: 'marketing', slug: null };
  const m = window.location.pathname.match(/^\/resources(?:\/([a-z0-9-]{1,100}))?\/?$/);
  if (m) return { surface: 'resources', slug: m[1] || null };
  const legal = window.location.pathname.match(/^\/(terms|privacy)\/?$/);
  if (legal) return { surface: legal[1] as 'terms' | 'privacy', slug: null };
  // Returning from Stripe checkout or the billing portal.
  if (new URLSearchParams(window.location.search).has('billing')) return { surface: 'studio', slug: null };
  return { surface: 'marketing', slug: null };
}

const STORAGE_KEY = 'stori_studio_projects_v1';

function loadInitialProjects(): StoryProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoryProject[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Fallback to curated sample stories
  }
  return createSampleProjects();
}

export default function App() {
  const [surface, setSurfaceState] = useState<Surface>(() => readRoute().surface);
  const [resourceSlug, setResourceSlug] = useState<string | null>(() => readRoute().slug);
  const [agentPrompt, setAgentPrompt] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<StudioTab>('home');
  const [projects, setProjects] = useState<StoryProject[]>(() => loadInitialProjects());
  const [activeProjectId, setActiveProjectId] = useState<string>(() => loadInitialProjects()[0].id);

  // Auth state kept cleanly in React memory (never writing auth tokens to localStorage)
  const [user, setUser] = useState<UserAccount | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup' | null>(null);

  // Staged human review draft
  const [pendingApproval, setPendingApproval] = useState<StagedDraftApproval | null>(null);
  const [isRevisingApproval, setIsRevisingApproval] = useState(false);

  // Toast feedback
  const [toast, setToast] = useState<string | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const [config, setConfig] = useState<SiteConfig | null>(null);
  const pendingPlanRef = useRef<'pro' | 'studio' | null>(null);

  useEffect(() => {
    platformApi.config().then(setConfig).catch(() => {});
    const billing = new URLSearchParams(window.location.search).get('billing');
    if (!billing) return;
    window.history.replaceState({}, '', '/');
    if (billing !== 'success') return;
    setToast('Thank you. Your new plan appears within a minute.');
    // The plan is set by Stripe's webhook, which can lag a few seconds behind the redirect.
    const timers = [4000, 15000].map((ms) => window.setTimeout(() => void refreshSession(), ms));
    return () => timers.forEach(window.clearTimeout);
  }, []);

  const activeProject =
    projects.find((p) => p.id === activeProjectId) || projects[0];

  function notify(msg: string) {
    setToast(msg);
  }

  // Keep the address bar in step with the screen so resource pages are shareable.
  function setSurface(next: Surface, slug: string | null = null) {
    setSurfaceState(next);
    setResourceSlug(next === 'resources' ? slug : null);
    const path =
      next === 'resources' ? `/resources${slug ? `/${slug}` : ''}` : next === 'terms' || next === 'privacy' ? `/${next}` : '/';
    if (window.location.pathname !== path) window.history.pushState({}, '', path);
  }

  useEffect(() => {
    const onPop = () => {
      const r = readRoute();
      setSurfaceState(r.surface);
      setResourceSlug(r.slug);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Restore the session from the secure refresh cookie, and keep the token fresh.
  useEffect(() => {
    onSessionRefreshed((session) => {
      if (session?.token) {
        setUser(session.user);
        setAuthToken(session.token);
      } else {
        setUser(null);
        setAuthToken(null);
      }
    });
    refreshSession().then((session) => {
      if (session?.token) void mergeSyncedProjects(session.token);
    });
    return () => onSessionRefreshed(() => {});
  }, []);

  function openShowrunner(prompt?: string) {
    if (prompt) setAgentPrompt(prompt);
    setActiveTab('agent');
    setSurface('studio');
    window.scrollTo({ top: 0 });
  }

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Persist projects to localStorage on change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
    } catch {
      // Ignore storage quota warnings
    }
  }, [projects]);

  // Debounced account sync when signed in
  useEffect(() => {
    if (!authToken || !activeProject) return;
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      storiApi.saveSyncedProject(authToken, activeProject).catch(() => {
        // Keep local copy safe
      });
    }, 1200);
    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [activeProject, authToken]);

  async function handleEnterStudio(initialFormat?: ProjectFormat, starterIdea?: string) {
    const tabMap: Record<ProjectFormat, StudioTab> = {
      manuscript: 'manuscript',
      screenplay: 'screenplay',
      production: 'production',
      'series-bible': 'cast-bible',
    };

    if (starterIdea) {
      const created = createBlankProject({
        title: 'Shaping Your Story...',
        premise: starterIdea,
        genre: 'Literary Mystery & Prestige Drama',
        tone: 'Atmospheric & Character-Driven',
        primaryFormat: initialFormat || 'manuscript',
        authorName: user?.name || 'Author Name',
      });
      setProjects((prev) => [created, ...prev]);
      setActiveProjectId(created.id);
      setActiveTab(tabMap[initialFormat || 'manuscript']);
      setSurface('studio');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      notify('Building your logline and three-act outline...');

      try {
        const arch = await storiApi.generateArchitecture(
          {
            premise: created.premise,
            genre: created.genre,
            tone: created.tone,
            primaryFormat: created.primaryFormat,
          },
          authToken
        );
        setProjects((prev) =>
          prev.map((p) =>
            p.id === created.id
              ? {
                  ...p,
                  title: arch.title || 'Untitled Story',
                  logline: arch.logline,
                  synopsis: arch.synopsis,
                  themes: arch.themes || [],
                  outline: arch.outline || [],
                  updatedAt: new Date().toISOString(),
                }
              : p
          )
        );
        notify(`"${arch.title}" outline is ready.`);
      } catch (err) {
        setProjects((prev) =>
          prev.map((p) => (p.id === created.id ? { ...p, title: 'New Story Draft' } : p))
        );
        notify(err instanceof Error ? err.message : 'Story created — click Refresh Outline to generate.');
      }
      return;
    }

    setActiveTab(initialFormat ? tabMap[initialFormat] : 'home');
    setSurface('studio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleOpenSampleProject(
    projectId: string,
    tab: 'manuscript' | 'screenplay' | 'production' = 'manuscript'
  ) {
    const existing = projects.find((p) => p.id === projectId);
    if (!existing) {
      const sample = createSampleProjects().find((p) => p.id === projectId);
      if (sample) {
        setProjects((prev) => [sample, ...prev]);
      }
    }
    setActiveProjectId(projectId);
    setActiveTab(tab);
    setSurface('studio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleAuthSuccess(loggedInUser: UserAccount, token: string) {
    setUser(loggedInUser);
    setAuthToken(token);
    setAuthModalMode(null);
    notify(`Welcome, ${loggedInUser.name}. Your studio is ready.`);
    await mergeSyncedProjects(token);
    const plan = pendingPlanRef.current;
    pendingPlanRef.current = null;
    if (plan) await startCheckout(plan, token);
  }

  async function startCheckout(plan: 'pro' | 'studio', token: string) {
    try {
      window.location.assign((await platformApi.checkout(token, plan)).url);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not start checkout.');
    }
  }

  function handleChoosePlan(plan: PlanTier) {
    if (plan === 'free') {
      if (user || !config?.accounts) void handleEnterStudio();
      else setAuthModalMode('signup');
      return;
    }
    if (authToken) {
      void startCheckout(plan, authToken);
      return;
    }
    pendingPlanRef.current = plan;
    setAuthModalMode('signup');
  }

  function handleImportDraft(result: ImportResult) {
    const format: ProjectFormat = result.scenes.length ? 'screenplay' : 'manuscript';
    const created = {
      ...createBlankProject({
        title: result.title,
        premise: '',
        genre: 'Drama',
        tone: 'Character-Driven',
        primaryFormat: format,
        authorName: user?.name || 'Author Name',
      }),
      chapters: result.chapters,
      scenes: result.scenes,
    };
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    setActiveTab(format);
    notify(
      result.scenes.length
        ? `Imported ${result.scenes.length} scenes. Check the formatting.`
        : `Imported ${result.chapters.length} chapters. Check the breaks.`
    );
  }

  async function mergeSyncedProjects(token: string) {
    try {
      const synced = await storiApi.listSyncedProjects(token);
      if (synced.projects.length > 0) {
        setProjects((prev) => {
          const byId = new Map<string, StoryProject>();
          // Keep whichever copy is newer, so an old browser copy cannot overwrite newer cloud work.
          for (const p of [...synced.projects, ...prev]) {
            const seen = byId.get(p.id);
            if (!seen || (p.updatedAt || '') > (seen.updatedAt || '')) byId.set(p.id, p);
          }
          return Array.from(byId.values());
        });
      }
    } catch {
      // Non-blocking
    }
  }

  function handleSignOut() {
    storiApi.signOut(authToken).catch(() => {});
    setUser(null);
    setAuthToken(null);
    notify('You have signed out.');
  }

  function updateActiveProject(updater: (prev: StoryProject) => StoryProject) {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? { ...updater(p), updatedAt: new Date().toISOString() }
          : p
      )
    );
  }

  function handleCreateNewProject() {
    const created = createBlankProject({
      title: 'Untitled Story',
      premise: '',
      genre: 'Literary Mystery & Prestige Drama',
      tone: 'Atmospheric & Emotional',
      primaryFormat: 'manuscript',
      authorName: user?.name || 'Author Name',
    });
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    setActiveTab('manuscript');
    notify('New blank story created.');
  }

  function handleDeleteProject(id: string) {
    if (projects.length <= 1) {
      notify('Keep at least one story in your studio.');
      return;
    }
    setProjects((prev) => {
      const remaining = prev.filter((p) => p.id !== id);
      if (activeProjectId === id && remaining[0]) {
        setActiveProjectId(remaining[0].id);
      }
      return remaining;
    });
    if (authToken) {
      storiApi.deleteSyncedProject(authToken, id).catch(() => {});
    }
    notify('Story removed from workspace.');
  }

  async function handleApproveDraft() {
    if (!pendingApproval) return;
    const item = pendingApproval;
    setPendingApproval(null);

    storiApi
      .confirmApproval(item.approvalId, authToken, { projectId: activeProject.id, toolName: item.toolName })
      .catch(() => {});

    if (item.toolName === 'draft_book_chapter') {
      const chapter: Chapter = { ...(item.payload as Chapter), status: 'approved' };
      updateActiveProject((prev) => ({
        ...prev,
        chapters: [...prev.chapters, chapter],
      }));
      setActiveTab('manuscript');
      notify(`Chapter ${chapter.number} approved and added to your manuscript.`);
    } else if (item.toolName === 'format_screenplay_scene') {
      const scene: ScreenplayScene = { ...(item.payload as ScreenplayScene), status: 'approved' };
      updateActiveProject((prev) => ({
        ...prev,
        scenes: [...prev.scenes, scene],
      }));
      setActiveTab('screenplay');
      notify(`Scene ${scene.sceneNumber} approved and added to your screenplay.`);
    } else if (item.toolName === 'compile_production_packet') {
      const plan: ProductionPlan = {
        ...(item.payload as ProductionPlan),
        status: 'approved',
      };
      updateActiveProject((prev) => ({
        ...prev,
        productionPlan: plan,
      }));
      setActiveTab('production');
      notify('Production development plan approved and saved.');
    }
  }

  async function handleReviseDraft(revisionNotes: string) {
    if (!pendingApproval) return;
    setIsRevisingApproval(true);
    try {
      if (pendingApproval.toolName === 'draft_book_chapter') {
        const prevCh = pendingApproval.payload as Chapter;
        const res = await storiApi.draftChapter(
          {
            project: activeProject,
            chapterNumber: prevCh.number,
            revisionNotes,
            requireApproval: true,
          },
          authToken
        );
        if (res.approval) setPendingApproval(res.approval);
        notify('Chapter revised with your notes.');
      } else if (pendingApproval.toolName === 'format_screenplay_scene') {
        const prevSc = pendingApproval.payload as ScreenplayScene;
        const res = await storiApi.draftScene(
          {
            project: activeProject,
            sceneNumber: prevSc.sceneNumber,
            revisionNotes,
            requireApproval: true,
          },
          authToken
        );
        if (res.approval) setPendingApproval(res.approval);
        notify('Scene rewritten with your notes.');
      } else if (pendingApproval.toolName === 'compile_production_packet') {
        const res = await storiApi.generateProductionPlan(
          {
            project: activeProject,
            revisionNotes,
            requireApproval: true,
          },
          authToken
        );
        if (res.approval) setPendingApproval(res.approval);
        notify('Production plan updated with your feedback.');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to revise draft right now.');
    } finally {
      setIsRevisingApproval(false);
    }
  }

  function handleImportProject(imported: StoryProject) {
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === imported.id);
      return exists ? prev.map((p) => (p.id === imported.id ? imported : p)) : [imported, ...prev];
    });
    setActiveProjectId(imported.id);
    setActiveTab('manuscript');
  }

  return (
    <>
      {surface === 'terms' || surface === 'privacy' ? (
        <LegalPage page={surface} supportEmail={config?.supportEmail || null} onHome={() => setSurface('marketing')} />
      ) : surface === 'marketing' ? (
        <MarketingSite
          user={user}
          config={config}
          onChoosePlan={handleChoosePlan}
          onOpenLegal={(page) => {
            setSurface(page);
            window.scrollTo({ top: 0 });
          }}
          onEnterStudio={handleEnterStudio}
          onOpenSampleProject={handleOpenSampleProject}
          onOpenAuth={(mode) => setAuthModalMode(mode)}
          onOpenResources={() => {
            setSurface('resources');
            window.scrollTo({ top: 0 });
          }}
        />
      ) : surface === 'resources' ? (
        <ResourcesHub
          slug={resourceSlug}
          isSignedIn={Boolean(user)}
          onSelect={(slug) => setSurface('resources', slug)}
          onHome={() => setSurface('marketing')}
          onEnterStudio={handleEnterStudio}
          onAskShowrunner={openShowrunner}
        />
      ) : (
        <div className="min-h-screen bg-[#FAF8F4] text-[#181715]">
          {/* Strict 3-Zone Studio Top Bar */}
          <header className="sticky top-0 z-30 border-b border-[#E5E0D5] bg-[#FAF8F4]/95 backdrop-blur-xs">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-8 gap-y-2 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setSurface('marketing')}
                aria-label="Return to Stori home"
                className="shrink-0 whitespace-nowrap"
              >
                <StoriLogo size="md" />
              </button>

              <nav className="order-last flex w-full items-center gap-6 overflow-x-auto lg:order-none lg:w-auto text-sm font-medium text-[#5C5852]">
                {(
                  [
                    ['home', 'Home'],
                    ['agent', 'Showrunner'],
                    ['skills', 'Skills'],
                    ['workspace', 'Workspace'],
                    ['manuscript', 'Manuscript'],
                    ['screenplay', 'Screenplay'],
                    ['cast-bible', 'Cast & Bible'],
                    ['production', 'Production'],
                    ['export', 'Export'],
                    ...(user?.isAdmin ? ([['owner', 'Owner']] as const) : []),
                  ] as [StudioTab, string][]
                ).map(([tabId, label]) => (
                  <button
                    key={tabId}
                    type="button"
                    onClick={() => setActiveTab(tabId)}
                    className={`shrink-0 whitespace-nowrap border-b-2 py-1 transition-colors ${
                      activeTab === tabId
                        ? 'border-[#1E3A5F] text-[#181715]'
                        : 'border-transparent hover:text-[#181715]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </nav>

              <div className="flex shrink-0 items-center gap-3">
                {user ? (
                  <div className="flex items-center gap-3">
                    <span className="hidden items-center gap-1.5 text-xs font-medium text-[#181715] sm:inline-flex">
                      <User className="h-3.5 w-3.5 text-[#5C5852]" />
                      {user.name}
                    </span>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D8D1C4] bg-white px-3.5 py-2 text-xs font-medium text-[#181715] transition-colors hover:bg-[#F2EFE9]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  </div>
                ) : config?.accounts === false ? null : (
                  <button
                    type="button"
                    onClick={() => setAuthModalMode('signin')}
                    className="whitespace-nowrap rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#162C49]"
                  >
                    Sign In
                  </button>
                )}
              </div>
            </div>
          </header>

          {/* Studio Two-Column Workspace */}
          <div className="mx-auto grid max-w-[1440px] gap-8 px-6 py-8 lg:grid-cols-12">
            {/* Left Story Rail */}
            <aside className="order-2 space-y-6 lg:order-1 lg:col-span-3">
              <div className="rounded-xl border border-[#E5E0D5] bg-[#F2EFE9]/75 p-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-[#5C5852]">Your Stories</h2>
                  <button
                    type="button"
                    onClick={handleCreateNewProject}
                    className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[#1E3A5F] hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New Story
                  </button>
                </div>

                <div className="mt-3 space-y-1.5">
                  {projects.map((p) => (
                    <div
                      key={p.id}
                      className={`group flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 transition-colors ${
                        p.id === activeProject.id
                          ? 'bg-white text-[#181715] shadow-xs'
                          : 'text-[#5C5852] hover:bg-white/60 hover:text-[#181715]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveProjectId(p.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate font-editorial text-sm font-semibold">{p.title}</p>
                        <p className="truncate text-[11px] text-[#5C5852] tabular-nums">
                          {p.chapters.length} ch · {p.scenes.length} sc · {p.characters.length} cast
                        </p>
                      </button>
                      {projects.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteProject(p.id)}
                          aria-label={`Delete ${p.title}`}
                          className="opacity-0 transition-opacity group-hover:opacity-100 text-[#9A9389] hover:text-[#9E2A2B]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Quiet Story Progress Summary */}
              <div className="rounded-xl border border-[#E5E0D5] bg-white p-5">
                <p className="text-xs font-semibold text-[#181715]">Story Checklist</p>
                <ul className="mt-3 space-y-2.5 text-xs text-[#5C5852]">
                  <li className="flex items-center justify-between">
                    <span>Logline &amp; Outline</span>
                    <span className={activeProject.outline.length > 0 ? 'text-[#1E6B45]' : ''}>
                      {activeProject.outline.length > 0 ? 'Ready' : 'Pending'}
                    </span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Character Profiles</span>
                    <span className={activeProject.characters.length > 0 ? 'text-[#1E6B45]' : ''}>
                      {activeProject.characters.length > 0
                        ? `${activeProject.characters.length} cast`
                        : 'Pending'}
                    </span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Manuscript Chapters</span>
                    <span className={activeProject.chapters.length > 0 ? 'text-[#1E6B45]' : ''}>
                      {activeProject.chapters.length} drafted
                    </span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Screenplay Scenes</span>
                    <span className={activeProject.scenes.length > 0 ? 'text-[#1E6B45]' : ''}>
                      {activeProject.scenes.length} written
                    </span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>SAG-AFTRA Plan</span>
                    <span
                      className={
                        activeProject.productionPlan.executiveSummary ? 'text-[#1E6B45]' : ''
                      }
                    >
                      {activeProject.productionPlan.executiveSummary ? 'Ready' : 'Draft'}
                    </span>
                  </li>
                </ul>

                {!user && config?.accounts && (
                  <div className="mt-5 border-t border-[#E5E0D5] pt-4">
                    <p className="text-xs text-[#5C5852]">
                      Want to keep your desk synced across sessions?
                    </p>
                    <button
                      type="button"
                      onClick={() => setAuthModalMode('signup')}
                      className="mt-2 text-xs font-medium text-[#1E3A5F] hover:underline"
                    >
                      Create a free writer account
                    </button>
                  </div>
                )}
              </div>
            </aside>

            {/* Main Editorial Canvas */}
            <main className="order-1 min-w-0 lg:order-2 lg:col-span-9">
              {pendingApproval && (
                <ReviewGateBanner
                  approval={pendingApproval}
                  isRevising={isRevisingApproval}
                  onApprove={handleApproveDraft}
                  onRevise={handleReviseDraft}
                  onDismiss={() => setPendingApproval(null)}
                />
              )}

              {activeTab === 'home' && (
                <Dashboard
                  user={user}
                  authToken={authToken}
                  config={config}
                  projects={projects}
                  onOpenProject={(id) => {
                    setActiveProjectId(id);
                    const format = projects.find((p) => p.id === id)?.primaryFormat || 'manuscript';
                    setActiveTab(format === 'series-bible' ? 'cast-bible' : format);
                  }}
                  onNewProject={handleCreateNewProject}
                  onImport={handleImportDraft}
                  onUpgrade={(plan) => handleChoosePlan(plan)}
                  onSignUp={() => setAuthModalMode('signup')}
                  onNotify={notify}
                />
              )}

              {activeTab === 'skills' && <SkillsLibrary onRun={openShowrunner} />}

              {activeTab === 'owner' && user?.isAdmin && authToken && <OwnerDashboard authToken={authToken} />}

              {activeTab === 'agent' && (
                <AgentStudio
                  project={activeProject}
                  authToken={authToken}
                  isSignedIn={Boolean(user)}
                  initialPrompt={agentPrompt}
                  onConsumeInitialPrompt={() => setAgentPrompt(null)}
                  onChangeProject={updateActiveProject}
                  onStageApproval={setPendingApproval}
                  onOpenResource={(slug) => setSurface('resources', slug)}
                  onRequireAccount={() => setAuthModalMode('signup')}
                  onNotify={notify}
                />
              )}

              {activeTab === 'workspace' && (
                <WorkspaceStudio
                  project={activeProject}
                  authToken={authToken}
                  isSignedIn={Boolean(user)}
                  onChangeProject={updateActiveProject}
                  onAskShowrunner={openShowrunner}
                  onOpenResource={(slug) => setSurface('resources', slug)}
                  onRequireAccount={() => setAuthModalMode('signup')}
                  onNotify={notify}
                />
              )}

              {activeTab === 'manuscript' && (
                <ManuscriptStudio
                  project={activeProject}
                  authToken={authToken}
                  onChangeProject={updateActiveProject}
                  onStageApproval={setPendingApproval}
                  onNotify={notify}
                />
              )}

              {activeTab === 'screenplay' && (
                <ScreenplayStudio
                  project={activeProject}
                  authToken={authToken}
                  onChangeProject={updateActiveProject}
                  onStageApproval={setPendingApproval}
                  onNotify={notify}
                />
              )}

              {activeTab === 'cast-bible' && (
                <CastBibleStudio
                  project={activeProject}
                  authToken={authToken}
                  onChangeProject={updateActiveProject}
                  onNotify={notify}
                />
              )}

              {activeTab === 'production' && (
                <ProductionStudio
                  project={activeProject}
                  authToken={authToken}
                  onChangeProject={updateActiveProject}
                  onStageApproval={setPendingApproval}
                  onNotify={notify}
                />
              )}

              {activeTab === 'export' && (
                <ExportStudio
                  project={activeProject}
                  onImportProject={handleImportProject}
                  onNotify={notify}
                />
              )}
            </main>
          </div>
        </div>
      )}

      {authModalMode && (
        <AuthModal
          initialMode={authModalMode}
          onClose={() => setAuthModalMode(null)}
          onSuccess={handleAuthSuccess}
        />
      )}

      {toast && (
        <div
          role="status"
          className="fixed right-6 bottom-6 z-50 max-w-sm rounded-lg border border-[#E5E0D5] bg-[#181715] px-4 py-3 text-sm text-[#FAF8F4] shadow-lg"
        >
          {toast}
        </div>
      )}
    </>
  );
}
