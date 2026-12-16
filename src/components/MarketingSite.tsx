import React, { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { GALLERY_COVERS } from '../data/sampleProjects';
import { storiApi } from '../lib/api';
import type { ProjectFormat, UserAccount } from '../types/stori';

interface MarketingSiteProps {
  user: UserAccount | null;
  onEnterStudio: (initialFormat?: ProjectFormat, starterIdea?: string) => void;
  onOpenAuth: (mode: 'signin' | 'signup') => void;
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
      'Start with a single paragraph and shape a crisp logline, three-act outline, and full literary chapters. Design your book cover in the same workspace and export straight to ePub and print-ready PDF.',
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
      'Write and generate scenes formatted to Hollywood studio margins, 12-point monospace pacing, and automatic scene breakdowns—so every page tracks accurately to a minute of screen time.',
    highlights: [
      'Authentic sluglines, action blocks, character cues, and dialogue',
      'Automatic scene breakdown list and runtime estimate',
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

export function MarketingSite({ user, onEnterStudio, onOpenAuth }: MarketingSiteProps) {
  const [heroIdea, setHeroIdea] = useState('');
  const [activePreview, setActivePreview] = useState<FormatPreviewKey>('manuscript');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterStatus, setNewsletterStatus] = useState<string | null>(null);
  const [newsletterError, setNewsletterError] = useState<string | null>(null);

  const preview = FORMAT_PREVIEWS[activePreview];

  function handleStartFromPrompt(e: React.FormEvent) {
    e.preventDefault();
    onEnterStudio('manuscript', heroIdea.trim() || undefined);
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
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#E5E0D5] bg-[#FAF8F4]/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4 lg:px-10">
          <a
            href="#top"
            className="shrink-0 whitespace-nowrap font-editorial text-2xl font-semibold tracking-tight text-[#181715]"
          >
            Stori
          </a>

          <nav className="hidden items-center gap-7 text-sm font-medium text-[#5C5852] md:flex">
            <a
              href="#how-it-works"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[#181715]"
            >
              How It Works
            </a>
            <a
              href="#formats"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[#181715]"
            >
              Formats
            </a>
            <a
              href="#production"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[#181715]"
            >
              Production
            </a>
            <button
              type="button"
              onClick={() => (user ? onEnterStudio() : onOpenAuth('signin'))}
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[#181715]"
            >
              {user ? `Signed in as ${user.name.split(' ')[0]}` : 'Sign In'}
            </button>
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

      {/* Hero Split Section */}
      <section id="top" className="mx-auto max-w-7xl px-6 pt-12 pb-16 lg:px-10 lg:pt-20 lg:pb-24">
        <div className="grid items-stretch gap-12 lg:grid-cols-12">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-sm font-medium text-[#5C5852]">
              Books · Screenplays · Series Bibles · Production Plans
            </p>
            <h1 className="mt-4 font-editorial text-[clamp(2.4rem,4.4vw,3.9rem)] leading-[1.08] font-semibold tracking-tight text-[#181715]">
              Turn a single idea into a finished book, script, or film plan.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-[#5C5852] sm:text-lg">
              Stori is an editorial studio built for authors, screenwriters, and independent
              producers. Share a spark of an idea to build your logline, outline, characters,
              chapters, cover art, and SAG-AFTRA production plan—with your voice in charge at every
              step.
            </p>

            <form onSubmit={handleStartFromPrompt} className="mt-8 max-w-xl space-y-3">
              <label htmlFor="hero-idea" className="block text-sm font-medium text-[#181715]">
                Start with a sentence or premise
              </label>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  id="hero-idea"
                  type="text"
                  value={heroIdea}
                  onChange={(e) => setHeroIdea(e.target.value)}
                  placeholder="A coastal sound architect hears voices from a vanished ship..."
                  className="flex-1 rounded-lg border border-[#E5E0D5] bg-white px-4 py-3 text-sm text-[#181715] placeholder:text-[#9A9389] focus:border-[#1E3A5F] focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#1E3A5F] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#162C49]"
                >
                  Start Your Story
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-1 text-sm text-[#5C5852]">
                {!user ? (
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="font-medium text-[#1E3A5F] underline-offset-4 hover:underline"
                  >
                    Create a free writer account
                  </button>
                ) : (
                  <span className="text-[#1E6B45]">Signed in as {user.name}</span>
                )}
                <span aria-hidden="true">·</span>
                <span>Export to ePub, PDF, and Fountain anytime</span>
              </div>
            </form>
          </div>

          {/* Right Editorial Cover Gallery Showcase */}
          <div className="lg:col-span-6">
            <div className="grid h-full grid-cols-12 gap-4 rounded-2xl border border-[#E5E0D5] bg-[#F2EFE9] p-5 sm:p-6">
              <div className="col-span-7 flex flex-col">
                <div className="relative flex-1 overflow-hidden rounded-xl border border-[#E5E0D5] bg-[#181715]">
                  <img
                    src={GALLERY_COVERS[0].url}
                    alt="The Glass Meridian editorial book cover illustration"
                    referrerPolicy="no-referrer"
                    className="h-full min-h-[340px] w-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-5 text-white">
                    <p className="text-xs text-white/80">Novel &amp; Feature Adaptation</p>
                    <p className="mt-1 font-editorial text-xl font-semibold">The Glass Meridian</p>
                  </div>
                </div>
              </div>

              <div className="col-span-5 flex flex-col gap-4">
                <div className="relative flex-1 overflow-hidden rounded-xl border border-[#E5E0D5] bg-[#181715]">
                  <img
                    src={GALLERY_COVERS[1].url}
                    alt="Last Reel at the Palace neo-noir screenplay cover"
                    referrerPolicy="no-referrer"
                    className="h-full min-h-[160px] w-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-3.5 text-white">
                    <p className="text-xs text-white/80">Feature Screenplay</p>
                    <p className="font-editorial text-sm font-semibold">Last Reel at the Palace</p>
                  </div>
                </div>

                <div className="relative flex-1 overflow-hidden rounded-xl border border-[#E5E0D5] bg-[#FAF8F4]">
                  <img
                    src={GALLERY_COVERS[2].url}
                    alt="Series Bible monograph cover art"
                    referrerPolicy="no-referrer"
                    className="h-full min-h-[160px] w-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-3.5 text-white">
                    <p className="text-xs text-white/80">Series Bible</p>
                    <p className="font-editorial text-sm font-semibold">World &amp; Cast Dossier</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Capability Strip Below Hero Split */}
        <div className="mt-14 grid gap-6 border-t border-[#E5E0D5] pt-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="font-mono text-xs text-[#5C5852] tabular-nums">01</p>
            <h3 className="mt-2 font-editorial text-lg font-semibold text-[#181715]">
              Logline to Full Chapters
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#5C5852]">
              Generate tight three-act outlines and full chapters with your review before anything
              locks.
            </p>
          </div>
          <div>
            <p className="font-mono text-xs text-[#5C5852] tabular-nums">02</p>
            <h3 className="mt-2 font-editorial text-lg font-semibold text-[#181715]">
              Living Character Profiles
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#5C5852]">
              Customize backstories, emotional flaws, and speaking voices that carry through every
              scene.
            </p>
          </div>
          <div>
            <p className="font-mono text-xs text-[#5C5852] tabular-nums">03</p>
            <h3 className="mt-2 font-editorial text-lg font-semibold text-[#181715]">
              SAG-AFTRA Production Guide
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#5C5852]">
              Match budgets to Low Budget &amp; New Media agreements, P&amp;H estimates, and AI
              consent checklists.
            </p>
          </div>
          <div>
            <p className="font-mono text-xs text-[#5C5852] tabular-nums">04</p>
            <h3 className="mt-2 font-editorial text-lg font-semibold text-[#181715]">
              Covers, ePub &amp; PDF
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#5C5852]">
              Design editorial cover jackets and download ready-to-share ePub, PDF, and Fountain
              files.
            </p>
          </div>
        </div>
      </section>

      {/* How It Works — Editorial Workflow */}
      <section id="how-it-works" className="border-t border-[#E5E0D5] bg-[#F2EFE9]/60 py-20">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-[#5C5852]">How Stori Works</p>
            <h2 className="mt-2 font-editorial text-3xl font-semibold tracking-tight text-[#181715] sm:text-4xl">
              A calm creative room where you stay the director.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#5C5852]">
              Behind the scenes, a dedicated team of story, character, script, and production
              specialists handles the heavy lifting—pausing for your approval at every major
              turning point.
            </p>
          </div>

          <div className="mt-12 grid gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-[#E5E0D5] bg-white p-8 lg:col-span-7">
              <p className="font-mono text-xs text-[#5C5852]">01. Shape the Spine</p>
              <h3 className="mt-3 font-editorial text-2xl font-semibold text-[#181715]">
                Turn a rough pitch into a tight dramatic structure
              </h3>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#5C5852]">
                Describe your world, a character dilemma, or a genre mood. Stori distills a sharp
                logline, a two-paragraph synopsis, and a six-beat three-act outline you can edit
                directly at any moment.
              </p>
            </div>

            <div className="rounded-xl border border-[#E5E0D5] bg-white p-8 lg:col-span-5">
              <p className="font-mono text-xs text-[#5C5852]">02. Cast Your Ensemble</p>
              <h3 className="mt-3 font-editorial text-2xl font-semibold text-[#181715]">
                Characters that sound distinct on every page
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#5C5852]">
                Generate and customize goals, blind spots, dialogue cadences, and casting roles so
                no two voices blur together.
              </p>
            </div>

            <div className="rounded-xl border border-[#E5E0D5] bg-white p-8 lg:col-span-5">
              <p className="font-mono text-xs text-[#5C5852]">03. Review &amp; Approve</p>
              <h3 className="mt-3 font-editorial text-2xl font-semibold text-[#181715]">
                Your notes guide every chapter and scene
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[#5C5852]">
                Major drafts pause for your sign-off. Approve cleanly into your manuscript or leave
                revision notes to reshape pacing, tone, or dialogue on the spot.
              </p>
            </div>

            <div className="rounded-xl border border-[#E5E0D5] bg-white p-8 lg:col-span-7">
              <p className="font-mono text-xs text-[#5C5852]">04. Publish or Pitch</p>
              <h3 className="mt-3 font-editorial text-2xl font-semibold text-[#181715]">
                Walk away with real books, scripts, and development packets
              </h3>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#5C5852]">
                Pair your work with custom cover art, verify your SAG-AFTRA low-budget or streaming
                tier, and download formatted ePub 3 books, print-ready PDFs, or Fountain
                screenplays.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Formats Showcase */}
      <section id="formats" className="mx-auto max-w-7xl px-6 py-20 lg:px-10">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-[#5C5852]">Every Medium, One Desk</p>
            <h2 className="mt-2 font-editorial text-3xl font-semibold tracking-tight text-[#181715] sm:text-4xl">
              Explore what you can build inside Stori.
            </h2>
          </div>

          <div className="flex flex-wrap gap-1 rounded-lg bg-[#F2EFE9] p-1">
            {(Object.keys(FORMAT_PREVIEWS) as FormatPreviewKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setActivePreview(key)}
                className={`whitespace-nowrap rounded-md px-3.5 py-2 text-xs font-medium transition-colors sm:text-sm ${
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

        <div className="mt-10 grid items-stretch gap-8 rounded-2xl border border-[#E5E0D5] bg-white p-6 sm:p-10 lg:grid-cols-12">
          <div className="flex flex-col justify-between lg:col-span-6">
            <div>
              <h3 className="font-editorial text-2xl font-semibold text-[#181715] sm:text-3xl">
                {preview.heading}
              </h3>
              <p className="mt-4 text-base leading-relaxed text-[#5C5852]">{preview.description}</p>
              <ul className="mt-6 space-y-3">
                {preview.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-3 text-sm text-[#181715]">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A5F]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-8">
              <button
                type="button"
                onClick={() => onEnterStudio(activePreview)}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#162C49]"
              >
                Try {preview.tabLabel} in Studio
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-[#E5E0D5] bg-[#FAF8F4] p-6 lg:col-span-6">
            <div>
              <p className="text-xs font-medium text-[#5C5852]">Live Studio Sample</p>
              <h4
                className={`mt-2 text-lg font-semibold text-[#181715] ${
                  activePreview === 'screenplay' ? 'font-script uppercase' : 'font-editorial'
                }`}
              >
                {preview.sampleHeading}
              </h4>
              <div
                className={`mt-4 space-y-4 text-sm leading-relaxed text-[#181715] ${
                  activePreview === 'screenplay' ? 'font-script' : ''
                }`}
              >
                {preview.sampleBody.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            </div>
            <div className="mt-6 flex items-center gap-4 border-t border-[#E5E0D5] pt-4">
              <img
                src={GALLERY_COVERS[preview.coverIndex].url}
                alt="Editorial project cover preview"
                referrerPolicy="no-referrer"
                className="h-16 w-12 rounded-md border border-[#E5E0D5] object-cover"
              />
              <div className="text-xs text-[#5C5852]">
                <p className="font-medium text-[#181715]">Included Sample Project</p>
                <p className="mt-0.5">Open in Stori to edit, expand, or export right away.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Production Standards Section */}
      <section id="production" className="border-t border-[#E5E0D5] bg-[#181715] py-20 text-[#FAF8F4]">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <div className="grid gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-sm font-medium text-[#C8C0B4]">Film &amp; Television Readiness</p>
              <h2 className="mt-3 font-editorial text-3xl font-semibold tracking-tight text-[#FAF8F4] sm:text-4xl">
                Built with SAG-AFTRA best practices at the core.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-[#C8C0B4]">
                Whether you are producing a $15,000 festival short or a $700,000 independent
                feature, Stori pairs creative storytelling with practical union guidance—covering
                budget tiers, performer scale minimums, Pension &amp; Health projections, and
                performer-first AI consent checklists.
              </p>
              <button
                type="button"
                onClick={() => onEnterStudio('production')}
                className="mt-8 inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#FAF8F4] px-5 py-2.5 text-sm font-medium text-[#181715] transition-colors hover:bg-[#ECE7DC]"
              >
                Open Production Planner
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-6 sm:grid-cols-2 lg:col-span-7">
              <div className="rounded-xl border border-white/15 bg-white/5 p-6">
                <p className="font-mono text-xs text-[#C8C0B4] tabular-nums">Under $50K · 40 Min</p>
                <h3 className="mt-2 font-editorial text-xl font-semibold text-white">
                  Micro-Budget &amp; Short Projects
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#C8C0B4]">
                  Streamlined guidance for indie shorts, festival showcases, and proof-of-concept
                  films with clear deferred-pay step-up notes.
                </p>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/5 p-6">
                <p className="font-mono text-xs text-[#C8C0B4] tabular-nums">$50K – $2M Tiers</p>
                <h3 className="mt-2 font-editorial text-xl font-semibold text-white">
                  Low Budget &amp; New Media
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#C8C0B4]">
                  Instant reference estimates for Ultra Low, Moderate Low, Low Budget Theatrical,
                  and New Media Categories A &amp; B including ~22% P&amp;H.
                </p>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/5 p-6">
                <p className="font-mono text-xs text-[#C8C0B4] tabular-nums">Performer Rights</p>
                <h3 className="mt-2 font-editorial text-xl font-semibold text-white">
                  AI &amp; Digital Replica Checklists
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#C8C0B4]">
                  Every development packet highlights conspicuous opt-in riders, 48-hour scan
                  notices, paid capture time, and per-project scope protections.
                </p>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/5 p-6">
                <p className="font-mono text-xs text-[#C8C0B4] tabular-nums">Delivery Ready</p>
                <h3 className="mt-2 font-editorial text-xl font-semibold text-white">
                  Export Your Full Packet
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#C8C0B4]">
                  Download a clean PDF development brief alongside your manuscript, formatted
                  screenplay, and cover art to share with financiers or cast.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Account Creation & Editorial Dispatch */}
      <section className="mx-auto max-w-7xl px-6 py-20 lg:px-10">
        <div className="grid items-center gap-12 rounded-2xl border border-[#E5E0D5] bg-[#F2EFE9] p-8 sm:p-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h2 className="font-editorial text-3xl font-semibold tracking-tight text-[#181715]">
              Ready to write your next book or screenplay?
            </h2>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-[#5C5852]">
              Create a free Stori account to save your stories, build character libraries, and
              export finished drafts whenever inspiration hits.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => (user ? onEnterStudio() : onOpenAuth('signup'))}
                className="whitespace-nowrap rounded-lg bg-[#1E3A5F] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#162C49]"
              >
                {user ? 'Go to Your Studio' : 'Create Free Account'}
              </button>
              <button
                type="button"
                onClick={() => onEnterStudio()}
                className="whitespace-nowrap rounded-lg border border-[#D8D1C4] bg-white px-5 py-3 text-sm font-medium text-[#181715] transition-colors hover:bg-[#FAF8F4]"
              >
                Explore Sample Studio
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E0D5] bg-white p-6 lg:col-span-5">
            <h3 className="font-editorial text-lg font-semibold text-[#181715]">
              The Stori Editorial Dispatch
            </h3>
            <p className="mt-1.5 text-sm text-[#5C5852]">
              Occasional craft notes on outlining, screenplay structure, and independent film
              production.
            </p>
            <form onSubmit={handleNewsletterSubmit} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
              <input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="you@example.com"
                className="flex-1 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#181715] placeholder:text-[#9A9389] focus:border-[#1E3A5F] focus:outline-none"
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
      </section>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#E5E0D5] py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-6 text-sm text-[#5C5852] sm:flex-row sm:items-center lg:px-10">
          <div className="flex items-center gap-3">
            <span className="font-editorial text-lg font-semibold text-[#181715]">Stori</span>
            <span aria-hidden="true">·</span>
            <span>Editorial Story &amp; Production Studio</span>
          </div>
          <p className="text-xs">
            © {new Date().getFullYear()} Stori. Every story you write belongs to you.
          </p>
        </div>
      </footer>
    </div>
  );
}
