import React, { useState } from 'react';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';
import { GALLERY_COVERS } from '../data/sampleProjects';
import { storiApi } from '../lib/api';
import type { ProjectFormat, UserAccount } from '../types/stori';
import { StoriLogo } from './StoriLogo';

interface MarketingSiteProps {
  user: UserAccount | null;
  onEnterStudio: (initialFormat?: ProjectFormat, starterIdea?: string) => void;
  onOpenSampleProject: (projectId: string, tab?: 'manuscript' | 'screenplay' | 'production') => void;
  onOpenAuth: (mode: 'signin' | 'signup') => void;
  onOpenResources: () => void;
}

type FormatPreviewKey = 'manuscript' | 'screenplay' | 'production' | 'series-bible';

const FORMAT_PREVIEWS: Record<
  FormatPreviewKey,
  {
    tabLabel: string;
    heading: string;
    description: string;
    highlights: string[];
    sampleHeading: string;
    sampleBody: string[];
    coverIndex: number;
  }
> = {
  manuscript: {
    tabLabel: 'Books & Manuscripts',
    heading: 'From rough premise to publication-ready chapters.',
    description:
      'Enter a single paragraph and shape a sharp logline, three-act outline, and full literary chapters. Design your book cover right beside your draft and export straight to ePub and print-ready PDF.',
    highlights: [
      'Automatic logline, synopsis, and chapter-by-chapter beats',
      'Review and guide every drafted chapter before locking it in',
      'Direct ePub 3 and formatted book PDF export with cover art',
    ],
    sampleHeading: 'Chapter 1 · The Survey at First Light',
    sampleBody: [
      'The road to North Head narrowed to a single ribbon of wet shale where the pines gave up fighting the salt wind. Clara Vance left her sedan beside the timber gate and carried her acoustic case up the final switchback on foot.',
      'Inside the glass observatory, her spectrum analyzer spiked cleanly at 340 hertz. Pressed against the seaward pane, the laminated glass was trembling—vibrating with the unmistakable cadence of someone speaking softly in the next room.',
    ],
    coverIndex: 0,
  },
  screenplay: {
    tabLabel: 'Screenplays',
    heading: 'Industry-standard scripts that read like cinema.',
    description:
      'Write and generate scenes formatted to Hollywood studio margins, 12-point monospace pacing, and automatic scene breakdowns—so every page tracks cleanly to a minute of screen time.',
    highlights: [
      'Authentic sluglines, action blocks, character cues, and dialogue',
      'Automatic scene breakdown index and runtime estimate',
      'Export to formatted screenplay PDF and Fountain files',
    ],
    sampleHeading: 'EXT. PALACE CINEMA - NIGHT',
    sampleBody: [
      'Rain hammers slick cobblestones. A single iron streetlamp spills warm amber light outside the art-deco PALACE CINEMA.',
      'ARTHUR (O.S.): "Box office closed ten minutes ago, friend."',
      'COURIER: "Good. This isn’t for the crowd. Thread reel four before midnight."',
    ],
    coverIndex: 1,
  },
  production: {
    tabLabel: 'Production Plans',
    heading: 'Built around real SAG-AFTRA production standards.',
    description:
      'Move smoothly from script to greenlight. Estimate your cast minimums and Pension & Health contributions across Low Budget and New Media agreements, and prepare modern AI & Digital Replica consent checklists.',
    highlights: [
      'Matches your budget and runtime to the right SAG-AFTRA tier',
      'Estimates principal scale wages plus 22% Pension & Health',
      'Includes conspicuous AI & Digital Replica consent checklists',
    ],
    sampleHeading: 'Production Brief · Moderate Low Budget (MPA)',
    sampleBody: [
      'Target Budget: $480,000 · 18 Shoot Days · 4 Principal Leads · 102 min feature runtime.',
      'Includes standalone bold all-caps Digital Replica opt-in checklist, 48-hour advance scan notice reminders, Exhibit G logging, and signatory filing timeline.',
    ],
    coverIndex: 0,
  },
  'series-bible': {
    tabLabel: 'Series Bibles & Cast',
    heading: 'Deep character dossiers and living story worlds.',
    description:
      'Craft unforgettable ensembles with clear goals, flaws, emotional arcs, and distinct dialogue voices. Every character note automatically informs how your scenes and chapters sound on the page.',
    highlights: [
      'Customizable character profiles with casting tier notes',
      'Structured world rules, recurring locations, and season arcs',
      'Visual cover and pitch-deck art direction in one place',
    ],
    sampleHeading: 'World Guide · North Head Maritime Series',
    sampleBody: [
      'Rule 01: Every eerie acoustic phenomenon has a grounded physical and architectural cause.',
      'Rule 02: Coastal gales physically sever the peninsula causeway, turning weather into a ticking clock.',
    ],
    coverIndex: 2,
  },
};

const FAQS = [
  {
    q: 'Do I own everything I write and generate in Stori?',
    a: 'Yes. Every logline, outline, chapter, screenplay scene, character profile, and cover layout you create belongs 100% to you. Export your work in open formats at any time.',
  },
  {
    q: 'How does draft review and approval work?',
    a: 'Whenever Stori drafts a new book chapter, screenplay scene, or production plan, it pauses and shows you a clean preview first. You can approve it straight into your project or leave revision notes to reshape pacing, dialogue, or tone before anything saves.',
  },
  {
    q: 'What export formats are included?',
    a: 'You can download publication-ready EPUB 3 books (with embedded cover art and table of contents), formatted Book Manuscript PDFs, 12pt Courier Industry Screenplay PDFs, Fountain (.fountain) files for Final Draft or Highland, and Production Development Plan PDFs.',
  },
  {
    q: 'How accurate are the SAG-AFTRA production tiers and checklists?',
    a: 'Stori’s reference library includes Micro-Budget, Short Project, Ultra Low Budget, Moderate Low Budget, Low Budget Theatrical, and New Media Categories A & B alongside ~22% Pension & Health projections and performer AI & Digital Replica consent checklists. Always confirm final rate sheets directly with the SAG-AFTRA Signatories Department prior to filming.',
  },
  {
    q: 'Can I write both a novel and a screenplay adaptation in the same project?',
    a: 'Yes. Every Stori project shares one unified premise, outline, cast ensemble, and series bible—so you can draft chapters in the Manuscript Room and adapt key moments into scenes in the Screenplay Room without duplicating your notes.',
  },
  {
    q: 'How are my stories saved?',
    a: 'Your work saves automatically in your workspace as you write, and creating a free writer account lets you sign in, sync projects to your account, and download full offline backups whenever you want.',
  },
];

export function MarketingSite({
  user,
  onEnterStudio,
  onOpenSampleProject,
  onOpenAuth,
  onOpenResources,
}: MarketingSiteProps) {
  const [heroIdea, setHeroIdea] = useState('');
  const [heroFormat, setHeroFormat] = useState<ProjectFormat>('manuscript');
  const [activePreview, setActivePreview] = useState<FormatPreviewKey>('manuscript');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Contact / Studio Consultation form state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactType, setContactType] = useState('Novel or Book');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactSuccess, setContactSuccess] = useState<string | null>(null);
  const [contactError, setContactError] = useState<string | null>(null);

  // Editorial dispatch form state
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterStatus, setNewsletterStatus] = useState<string | null>(null);
  const [newsletterError, setNewsletterError] = useState<string | null>(null);

  const preview = FORMAT_PREVIEWS[activePreview];

  function handleStartFromPrompt(e: React.FormEvent) {
    e.preventDefault();
    onEnterStudio(heroFormat, heroIdea.trim() || undefined);
  }

  async function handleContactSubmit(e: React.FormEvent) {
    e.preventDefault();
    setContactError(null);
    setContactSuccess(null);
    setContactSubmitting(true);
    try {
      const res = await storiApi.submitContact({
        name: contactName,
        email: contactEmail,
        projectType: contactType,
        message: contactMessage,
      });
      setContactSuccess(res.message);
      setContactName('');
      setContactEmail('');
      setContactMessage('');
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Unable to send inquiry right now.');
    } finally {
      setContactSubmitting(false);
    }
  }

  async function handleNewsletterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setNewsletterError(null);
    setNewsletterStatus(null);
    try {
      const res = await storiApi.subscribeNewsletter(newsletterEmail);
      setNewsletterStatus(res.message);
      setNewsletterEmail('');
    } catch (err) {
      setNewsletterError(err instanceof Error ? err.message : 'Please enter a valid email.');
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#181715]">
      {/* Valist-Structured Sticky 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E5E0D5] bg-[#FAF8F4]/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4 lg:px-10">
          <a href="#top" className="shrink-0 whitespace-nowrap" aria-label="Stori Home">
            <StoriLogo size="md" />
          </a>

          <nav className="hidden items-center gap-7 text-sm font-medium text-[#5C5852] md:flex">
            <a
              href="#capabilities"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[#181715]"
            >
              Capabilities
            </a>
            <a
              href="#showcase"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[#181715]"
            >
              Showcase
            </a>
            <a
              href="#process"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[#181715]"
            >
              Process
            </a>
            <a
              href="#pricing"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[#181715]"
            >
              Plans
            </a>
            <a
              href="#faq"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[#181715]"
            >
              FAQ
            </a>
            <a
              href="/resources"
              onClick={(e) => {
                e.preventDefault();
                onOpenResources();
              }}
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[#181715]"
            >
              Resources
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onEnterStudio()}
              className="whitespace-nowrap rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#162C49]"
            >
              {user ? 'Open Studio' : 'Start Writing'}
            </button>
          </div>
        </div>
      </header>

      {/* Valist High-Impact Hero Section */}
      <section id="top" className="mx-auto max-w-7xl px-6 pt-14 pb-16 lg:px-10 lg:pt-20 lg:pb-24">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-medium text-[#5C5852]">
            Novels · Screenplays · Series Bibles · SAG-AFTRA Production Plans
          </p>
          <h1 className="mt-4 font-editorial text-[clamp(2.5rem,5vw,4.25rem)] leading-[1.06] font-semibold tracking-tight text-[#181715]">
            Turn one story idea into a finished book, script, or film plan.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-[#5C5852] sm:text-lg">
            Stori is the editorial workspace for authors, screenwriters, and independent producers.
            Enter your premise to generate a sharp logline, three-act outline, living character
            dossiers, full chapters, cover art, and a SAG-AFTRA development packet—with your
            approval at every turn.
          </p>
        </div>

        {/* Interactive Valist Live Prompt Launcher (Wired Directly to Backend!) */}
        <form
          onSubmit={handleStartFromPrompt}
          className="mx-auto mt-10 max-w-3xl rounded-2xl border border-[#E5E0D5] bg-white p-4 shadow-xs sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E0D5] pb-3.5">
            <span className="text-xs font-medium text-[#5C5852]">Choose your starting format</span>
            <div className="flex flex-wrap gap-1 rounded-lg bg-[#F2EFE9] p-1">
              {(
                [
                  ['manuscript', 'Book Manuscript'],
                  ['screenplay', 'Screenplay'],
                  ['production', 'Production Plan'],
                  ['series-bible', 'Series Bible'],
                ] as const
              ).map(([fmt, label]) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setHeroFormat(fmt)}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    heroFormat === fmt
                      ? 'bg-white text-[#181715] shadow-xs'
                      : 'text-[#5C5852] hover:text-[#181715]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3.5 flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={heroIdea}
              onChange={(e) => setHeroIdea(e.target.value)}
              placeholder="e.g. A coastal acoustic architect discovers voices recorded inside a cliffside lighthouse..."
              className="flex-1 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-4 py-3 text-sm text-[#181715] placeholder:text-[#9A9389] focus:border-[#1E3A5F] focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#1E3A5F] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#162C49]"
            >
              Build Your Story
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#5C5852]">
            <div className="flex flex-wrap items-center gap-3">
              {user ? (
                <span className="font-medium text-[#1E6B45]">Signed in as {user.name}</span>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="font-medium text-[#1E3A5F] underline-offset-4 hover:underline"
                  >
                    Create free account
                  </button>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signin')}
                    className="font-medium text-[#181715] underline-offset-4 hover:underline"
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>
            <span>Instant ePub, PDF &amp; Fountain exports · You own 100% of your writing</span>
          </div>
        </form>

        {/* Valist Framed Product Stage */}
        <div className="mt-12 rounded-2xl border border-[#E5E0D5] bg-[#F2EFE9] p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5">
            <p className="text-xs font-medium text-[#5C5852]">
              Inside the Studio · Preview live formats before you begin
            </p>
            <div className="flex flex-wrap gap-1 rounded-lg bg-[#E8E2D6] p-1">
              {(Object.keys(FORMAT_PREVIEWS) as FormatPreviewKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActivePreview(key)}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    activePreview === key
                      ? 'bg-white text-[#181715] shadow-xs'
                      : 'text-[#5C5852] hover:text-[#181715]'
                  }`}
                >
                  {FORMAT_PREVIEWS[key].tabLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="grid items-stretch gap-6 rounded-xl border border-[#E5E0D5] bg-white p-6 sm:p-8 lg:grid-cols-12">
            <div className="flex flex-col justify-between lg:col-span-5">
              <div>
                <h2 className="font-editorial text-2xl font-semibold text-[#181715]">
                  {preview.heading}
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#5C5852]">
                  {preview.description}
                </p>
                <ul className="mt-5 space-y-2.5">
                  {preview.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm text-[#181715]">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A5F]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-6 pt-4">
                <button
                  type="button"
                  onClick={() => onEnterStudio(activePreview)}
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#181715] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#2E2C29]"
                >
                  Open {preview.tabLabel}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-12 lg:col-span-7">
              <div className="flex flex-col justify-between rounded-xl border border-[#E5E0D5] bg-[#FAF8F4] p-5 sm:col-span-8">
                <div>
                  <p className="text-xs text-[#5C5852]">Studio Draft Preview</p>
                  <h3
                    className={`mt-2 text-base font-semibold text-[#181715] ${
                      activePreview === 'screenplay' ? 'font-script uppercase' : 'font-editorial'
                    }`}
                  >
                    {preview.sampleHeading}
                  </h3>
                  <div
                    className={`mt-3 space-y-3 text-sm leading-relaxed text-[#181715] ${
                      activePreview === 'screenplay' ? 'font-script text-xs' : ''
                    }`}
                  >
                    {preview.sampleBody.map((line, idx) => (
                      <p key={idx}>{line}</p>
                    ))}
                  </div>
                </div>
                <p className="mt-5 border-t border-[#E5E0D5] pt-3 text-xs text-[#5C5852]">
                  Editable inline · Exportable to ePub, PDF &amp; Fountain
                </p>
              </div>

              <div className="overflow-hidden rounded-xl border border-[#E5E0D5] bg-[#181715] sm:col-span-4">
                <img
                  src={GALLERY_COVERS[preview.coverIndex].url}
                  alt={GALLERY_COVERS[preview.coverIndex].label}
                  referrerPolicy="no-referrer"
                  className="h-full min-h-[220px] w-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Clean Unboxed Format & Deliverable Strip */}
        <div className="mt-10 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium text-[#5C5852]">
          <span>Book Manuscripts</span>
          <span aria-hidden="true">·</span>
          <span>Feature Screenplays</span>
          <span aria-hidden="true">·</span>
          <span>Television Pilots</span>
          <span aria-hidden="true">·</span>
          <span>Series Bibles</span>
          <span aria-hidden="true">·</span>
          <span>SAG-AFTRA Production Plans</span>
          <span aria-hidden="true">·</span>
          <span>ePub 3 &amp; Print PDF</span>
        </div>
      </section>

      {/* Valist Capabilities Asymmetric Bento Grid */}
      <section id="capabilities" className="border-t border-[#E5E0D5] bg-[#F2EFE9]/60 py-20">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-[#5C5852]">Capabilities</p>
            <h2 className="mt-2 font-editorial text-3xl font-semibold tracking-tight text-[#181715] sm:text-4xl">
              Everything you need from first spark to final export.
            </h2>
          </div>

          <div className="mt-12 grid gap-6 lg:grid-cols-12">
            <div className="flex flex-col justify-between rounded-xl border border-[#E5E0D5] bg-white p-8 lg:col-span-7">
              <div>
                <p className="font-mono text-xs text-[#5C5852]">01. Narrative Architecture</p>
                <h3 className="mt-3 font-editorial text-2xl font-semibold text-[#181715]">
                  Loglines, three-act outlines, and full chapters that hold together
                </h3>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#5C5852]">
                  Turn a rough concept into a tight dramatic spine with clear stakes, emotional
                  turning points, and complete chapters you can edit or revise with plain-English
                  notes before adding them to your manuscript.
                </p>
              </div>
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => onEnterStudio('manuscript')}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1E3A5F] hover:underline"
                >
                  Open Manuscript Room
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[#E5E0D5] bg-white p-8 lg:col-span-5">
              <div>
                <p className="font-mono text-xs text-[#5C5852]">02. Cast &amp; World</p>
                <h3 className="mt-3 font-editorial text-2xl font-semibold text-[#181715]">
                  Customizable character dossiers &amp; series bibles
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#5C5852]">
                  Shape goals, hidden flaws, dialogue cadence, casting roles, and world laws so
                  every character speaks unmistakably across every chapter and scene.
                </p>
              </div>
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => onEnterStudio('series-bible')}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1E3A5F] hover:underline"
                >
                  Open Cast &amp; Bible
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[#E5E0D5] bg-white p-8 lg:col-span-5">
              <div>
                <p className="font-mono text-xs text-[#5C5852]">03. Cinema Craft</p>
                <h3 className="mt-3 font-editorial text-2xl font-semibold text-[#181715]">
                  Screenplays formatted for table reads &amp; camera
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#5C5852]">
                  Write directly in 12pt Courier with automatic scene breakdowns, page-to-minute
                  timing, and instant PDF or Fountain downloads.
                </p>
              </div>
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => onEnterStudio('screenplay')}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1E3A5F] hover:underline"
                >
                  Open Screenplay Room
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[#E5E0D5] bg-white p-8 lg:col-span-7">
              <div>
                <p className="font-mono text-xs text-[#5C5852]">04. Production &amp; Packaging</p>
                <h3 className="mt-3 font-editorial text-2xl font-semibold text-[#181715]">
                  SAG-AFTRA budget tiers, AI consent checklists &amp; cover art
                </h3>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#5C5852]">
                  Match your budget and runtime to Low Budget or New Media agreement tiers, project
                  principal cast minimums plus ~22% Pension &amp; Health, prepare performer-first
                  AI Digital Replica checklists, and design custom cover jackets.
                </p>
              </div>
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => onEnterStudio('production')}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1E3A5F] hover:underline"
                >
                  Open Production Planner
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Valist Showcase / Interactive Case Studies */}
      <section id="showcase" className="mx-auto max-w-7xl px-6 py-20 lg:px-10">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-[#5C5852]">Featured Studio Projects</p>
            <h2 className="mt-2 font-editorial text-3xl font-semibold tracking-tight text-[#181715] sm:text-4xl">
              Step straight into complete working stories.
            </h2>
          </div>
          <p className="max-w-sm text-sm text-[#5C5852]">
            Open any sample project below to edit chapters, test the SAG-AFTRA calculator, or export
            a real ePub and PDF immediately.
          </p>
        </div>

        <div className="mt-12 grid gap-8 lg:grid-cols-2">
          {/* Case Study 1 */}
          <div className="grid items-stretch overflow-hidden rounded-2xl border border-[#E5E0D5] bg-white sm:grid-cols-12">
            <div className="sm:col-span-5">
              <img
                src={GALLERY_COVERS[0].url}
                alt="The Glass Meridian cover art"
                referrerPolicy="no-referrer"
                className="h-full min-h-[260px] w-full object-cover"
              />
            </div>
            <div className="flex flex-col justify-between p-7 sm:col-span-7">
              <div>
                <p className="text-xs text-[#5C5852]">Literary Mystery · Book &amp; Feature Film</p>
                <h3 className="mt-2 font-editorial text-2xl font-semibold text-[#181715]">
                  The Glass Meridian
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#5C5852]">
                  An acoustic architect returns to decommission her father’s cliffside observatory
                  and uncovers voices recorded the night her brother disappeared.
                </p>
                <div className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#5C5852] tabular-nums">
                  <span>6-beat outline</span>
                  <span aria-hidden="true">·</span>
                  <span>3 character dossiers</span>
                  <span aria-hidden="true">·</span>
                  <span>$480K MPA plan</span>
                </div>
              </div>
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => onOpenSampleProject('proj_glass_meridian', 'manuscript')}
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#1E3A5F] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#162C49]"
                >
                  Open in Studio
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Case Study 2 */}
          <div className="grid items-stretch overflow-hidden rounded-2xl border border-[#E5E0D5] bg-white sm:grid-cols-12">
            <div className="sm:col-span-5">
              <img
                src={GALLERY_COVERS[1].url}
                alt="Last Reel at the Palace cover art"
                referrerPolicy="no-referrer"
                className="h-full min-h-[260px] w-full object-cover"
              />
            </div>
            <div className="flex flex-col justify-between p-7 sm:col-span-7">
              <div>
                <p className="text-xs text-[#5C5852]">Neo-Noir Thriller · Feature Screenplay</p>
                <h3 className="mt-2 font-editorial text-2xl font-semibold text-[#181715]">
                  Last Reel at the Palace
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#5C5852]">
                  On the closing night of a historic cinema, a veteran projectionist discovers a
                  missing nitrate reel that exposes an unsolved studio disappearance.
                </p>
                <div className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#5C5852] tabular-nums">
                  <span>Formatted script</span>
                  <span aria-hidden="true">·</span>
                  <span>$240K UPA plan</span>
                  <span aria-hidden="true">·</span>
                  <span>Fountain &amp; PDF</span>
                </div>
              </div>
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => onOpenSampleProject('proj_palace_rain', 'screenplay')}
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#181715] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#2F2D2A]"
                >
                  Open Screenplay
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Valist Dark Process Sequence */}
      <section id="process" className="border-t border-[#E5E0D5] bg-[#181715] py-20 text-[#FAF8F4]">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-[#C8C0B4]">How It Works</p>
            <h2 className="mt-2 font-editorial text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Four clear steps from blank page to finished package.
            </h2>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                num: '01',
                title: 'Enter Your Spark',
                body: 'Drop in a sentence, character dilemma, or mood. Choose manuscript, screenplay, series bible, or production plan.',
              },
              {
                num: '02',
                title: 'Shape Outline & Cast',
                body: 'Generate your logline, six-beat three-act outline, and editable character profiles with distinct speaking voices.',
              },
              {
                num: '03',
                title: 'Review Every Draft',
                body: 'Every new chapter, scene, or development packet pauses for your sign-off or revision notes before joining your story.',
              },
              {
                num: '04',
                title: 'Export & Share',
                body: 'Pair your work with custom cover art and download ePub 3 books, formatted PDFs, Fountain scripts, or SAG-AFTRA packets.',
              },
            ].map((step) => (
              <div
                key={step.num}
                className="rounded-xl border border-white/15 bg-white/5 p-6"
              >
                <p className="font-mono text-xs text-[#C8C0B4] tabular-nums">{step.num}</p>
                <h3 className="mt-3 font-editorial text-xl font-semibold text-white">
                  {step.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#C8C0B4]">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Valist Plans Section */}
      <section id="pricing" className="mx-auto max-w-7xl px-6 py-20 lg:px-10">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-medium text-[#5C5852]">Studio Access</p>
          <h2 className="mt-2 font-editorial text-3xl font-semibold tracking-tight text-[#181715] sm:text-4xl">
            Simple plans built for every stage of your story.
          </h2>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {/* Tier 1 */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#E5E0D5] bg-white p-8">
            <div>
              <p className="text-xs font-medium text-[#5C5852]">For Solo Authors</p>
              <h3 className="mt-2 font-editorial text-2xl font-semibold text-[#181715]">
                Writer Desk
              </h3>
              <p className="mt-3 font-mono text-3xl font-semibold text-[#181715] tabular-nums">
                Free
              </p>
              <p className="mt-2 text-sm text-[#5C5852]">
                Start drafting novels, outlines, character dossiers, and covers immediately.
              </p>
              <ul className="mt-6 space-y-2.5 border-t border-[#E5E0D5] pt-6 text-sm text-[#181715]">
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A5F]" />
                  <span>Unlimited local story workspaces</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A5F]" />
                  <span>Loglines, outlines, cast &amp; chapters</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A5F]" />
                  <span>Full ePub 3, PDF &amp; Fountain exports</span>
                </li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => (user ? onEnterStudio() : onOpenAuth('signup'))}
              className="mt-8 w-full whitespace-nowrap rounded-lg border border-[#D8D1C4] bg-white px-5 py-2.5 text-sm font-medium text-[#181715] transition-colors hover:bg-[#FAF8F4]"
            >
              {user ? 'Open Your Studio' : 'Create Free Account'}
            </button>
          </div>

          {/* Tier 2 — Highlighted */}
          <div className="flex flex-col justify-between rounded-2xl border-2 border-[#1E3A5F] bg-white p-8">
            <div>
              <p className="text-xs font-medium text-[#1E3A5F]">For Screenwriters &amp; Producers</p>
              <h3 className="mt-2 font-editorial text-2xl font-semibold text-[#181715]">
                Full Studio Suite
              </h3>
              <p className="mt-3 font-mono text-3xl font-semibold text-[#181715] tabular-nums">
                Included
              </p>
              <p className="mt-2 text-sm text-[#5C5852]">
                Every format, approval gate, cover designer, and SAG-AFTRA production tool unlocked.
              </p>
              <ul className="mt-6 space-y-2.5 border-t border-[#E5E0D5] pt-6 text-sm text-[#181715]">
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A5F]" />
                  <span>Screenplay Room with scene breakdowns</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A5F]" />
                  <span>SAG-AFTRA budget &amp; P&amp;H planner</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A5F]" />
                  <span>AI Digital Replica consent checklists</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A5F]" />
                  <span>Downloadable Portable Studio Pack (.zip)</span>
                </li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => onEnterStudio()}
              className="mt-8 w-full whitespace-nowrap rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#162C49]"
            >
              Launch Full Studio
            </button>
          </div>

          {/* Tier 3 */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#E5E0D5] bg-white p-8">
            <div>
              <p className="text-xs font-medium text-[#5C5852]">For Writers’ Rooms &amp; Slate Teams</p>
              <h3 className="mt-2 font-editorial text-2xl font-semibold text-[#181715]">
                Production House
              </h3>
              <p className="mt-3 font-mono text-3xl font-semibold text-[#181715] tabular-nums">
                Custom
              </p>
              <p className="mt-2 text-sm text-[#5C5852]">
                Tailored slate workflows, private team storage, and custom production templates.
              </p>
              <ul className="mt-6 space-y-2.5 border-t border-[#E5E0D5] pt-6 text-sm text-[#181715]">
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A5F]" />
                  <span>Dedicated Supabase project storage</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A5F]" />
                  <span>Custom studio agreements &amp; pitch decks</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A5F]" />
                  <span>Direct onboarding with our editorial team</span>
                </li>
              </ul>
            </div>
            <a
              href="#contact"
              className="mt-8 block w-full whitespace-nowrap rounded-lg border border-[#D8D1C4] bg-white px-5 py-2.5 text-center text-sm font-medium text-[#181715] transition-colors hover:bg-[#FAF8F4]"
            >
              Request Team Walkthrough
            </a>
          </div>
        </div>
      </section>

      {/* Valist Interactive FAQ Accordion */}
      <section id="faq" className="border-t border-[#E5E0D5] bg-[#F2EFE9]/60 py-20">
        <div className="mx-auto max-w-4xl px-6 lg:px-10">
          <div className="text-center">
            <p className="text-sm font-medium text-[#5C5852]">Questions</p>
            <h2 className="mt-2 font-editorial text-3xl font-semibold tracking-tight text-[#181715] sm:text-4xl">
              Frequently asked questions
            </h2>
          </div>

          <div className="mt-10 divide-y divide-[#E5E0D5] rounded-2xl border border-[#E5E0D5] bg-white">
            {FAQS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={item.q} className="px-6 py-5">
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-4 text-left"
                  >
                    <span className="font-editorial text-lg font-semibold text-[#181715]">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#5C5852] transition-transform duration-150 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-3 pr-8 text-sm leading-relaxed text-[#5C5852]">{item.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Valist Lead Capture / Consultation + Dispatch Section (100% Backend-Wired) */}
      <section id="contact" className="mx-auto max-w-7xl px-6 py-20 lg:px-10">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="flex flex-col justify-between lg:col-span-5">
            <div>
              <p className="text-sm font-medium text-[#5C5852]">Talk With Stori</p>
              <h2 className="mt-2 font-editorial text-3xl font-semibold tracking-tight text-[#181715]">
                Bringing a slate, writers’ room, or indie feature into Stori?
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#5C5852]">
                Send us a note about your manuscript, screenplay, or production schedule. Every
                inquiry goes directly to our studio desk with an instant confirmation reference.
              </p>
            </div>

            {/* Newsletter Dispatch */}
            <div className="mt-10 rounded-xl border border-[#E5E0D5] bg-[#F2EFE9] p-6">
              <h3 className="font-editorial text-lg font-semibold text-[#181715]">
                The Stori Editorial Dispatch
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#5C5852]">
                Occasional craft essays on outlining, dialogue, and independent film production.
              </p>
              <form onSubmit={handleNewsletterSubmit} className="mt-4 flex flex-col gap-2 sm:flex-row">
                <input
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="flex-1 rounded-lg border border-[#E5E0D5] bg-white px-3.5 py-2.5 text-sm text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
                />
                <button
                  type="submit"
                  className="shrink-0 whitespace-nowrap rounded-lg bg-[#181715] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#2F2D2A]"
                >
                  Join Dispatch
                </button>
              </form>
              {newsletterStatus && (
                <p className="mt-2.5 text-xs font-medium text-[#1E6B45]">{newsletterStatus}</p>
              )}
              {newsletterError && (
                <p className="mt-2.5 text-xs font-medium text-[#9E2A2B]">{newsletterError}</p>
              )}
            </div>
          </div>

          <form
            onSubmit={handleContactSubmit}
            className="space-y-4 rounded-2xl border border-[#E5E0D5] bg-white p-8 lg:col-span-7"
          >
            <h3 className="font-editorial text-2xl font-semibold text-[#181715]">
              Request a Studio Walkthrough
            </h3>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#181715]">Your name</label>
                <input
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Elena Vance"
                  className="mt-1.5 w-full rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#181715]">Email address</label>
                <input
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="elena@studio.com"
                  className="mt-1.5 w-full rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#181715]">What are you building?</label>
              <select
                value={contactType}
                onChange={(e) => setContactType(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
              >
                <option value="Novel or Book">Novel or Book Manuscript</option>
                <option value="Feature Screenplay">Feature Screenplay or TV Pilot</option>
                <option value="Indie Film Production">Indie Film &amp; SAG-AFTRA Development</option>
                <option value="Writers Room / Slate">Writers’ Room or Production Company</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#181715]">
                Tell us about your project
              </label>
              <textarea
                rows={4}
                required
                minLength={10}
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                placeholder="Share your format, timeline, or how you'd like to use Stori..."
                className="mt-1.5 w-full rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>

            {contactSuccess && (
              <div className="rounded-lg border border-[#1E6B45]/30 bg-[#1E6B45]/5 px-4 py-3 text-sm text-[#1E6B45]">
                {contactSuccess}
              </div>
            )}
            {contactError && (
              <div className="rounded-lg border border-[#9E2A2B]/30 bg-[#9E2A2B]/5 px-4 py-3 text-sm text-[#9E2A2B]">
                {contactError}
              </div>
            )}

            <button
              type="submit"
              disabled={contactSubmitting}
              className="whitespace-nowrap rounded-lg bg-[#1E3A5F] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#162C49] disabled:opacity-60"
            >
              {contactSubmitting ? 'Sending Inquiry...' : 'Send Studio Inquiry'}
            </button>
          </form>
        </div>
      </section>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#E5E0D5] py-12">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-6 text-sm text-[#5C5852] md:flex-row md:items-center lg:px-10">
          <div className="flex items-center gap-3">
            <StoriLogo size="sm" />
            <span aria-hidden="true">·</span>
            <span>Editorial Story &amp; Production Studio</span>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs">
            <a href="#capabilities" className="hover:text-[#181715]">
              Capabilities
            </a>
            <a href="#showcase" className="hover:text-[#181715]">
              Showcase
            </a>
            <a href="#pricing" className="hover:text-[#181715]">
              Plans
            </a>
            <a href="#faq" className="hover:text-[#181715]">
              FAQ
            </a>
            <a
              href="/resources"
              onClick={(e) => {
                e.preventDefault();
                onOpenResources();
              }}
              className="hover:text-[#181715]"
            >
              Resources
            </a>
            <button
              type="button"
              onClick={() => (user ? onEnterStudio() : onOpenAuth('signin'))}
              className="hover:text-[#181715]"
            >
              {user ? 'Open Studio' : 'Sign In'}
            </button>
          </div>
          <p className="text-xs">
            © {new Date().getFullYear()} Stori. Every story you write belongs to you.
          </p>
        </div>
      </footer>
    </div>
  );
}
