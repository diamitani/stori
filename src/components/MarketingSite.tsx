/**
 * Landing page. Rule for editing it: only claim what the product does today.
 * No made-up customer counts, quotes or logos.
 */
import React, { useState } from 'react';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';
import { GALLERY_COVERS } from '../data/sampleProjects';
import { storiApi, type SiteConfig } from '../lib/api';
import { GUEST_DAILY_AI_ACTIONS, PLANS } from '../lib/plans';
import type { PlanTier, ProjectFormat, UserAccount } from '../types/stori';
import { StoriLogo } from './StoriLogo';

interface MarketingSiteProps {
  user: UserAccount | null;
  config: SiteConfig | null;
  onEnterStudio: (initialFormat?: ProjectFormat, starterIdea?: string) => void;
  onOpenSampleProject: (projectId: string, tab?: 'manuscript' | 'screenplay' | 'production') => void;
  onOpenAuth: (mode: 'signin' | 'signup') => void;
  onOpenResources: () => void;
  onOpenLegal: (page: 'terms' | 'privacy') => void;
  onChoosePlan: (plan: PlanTier) => void;
}

const SHOTS = [
  { id: 'showrunner', label: 'Showrunner', title: 'An agent that knows your project', body: 'Ask for notes, a next step or a draft. It uses your outline and characters, cites the built-in library, and runs one-click skills.' },
  { id: 'manuscript', label: 'Manuscript', title: 'Chapters you approve', body: 'Every drafted chapter waits for your sign-off. Send revision notes or keep it. Export to EPUB or PDF.' },
  { id: 'production', label: 'Production', title: 'A plan before you hire', body: 'See which SAG-AFTRA agreement your budget points to, with estimates to confirm, a schedule and an AI consent checklist.' },
  { id: 'dashboard', label: 'Your desk', title: 'Always know what is next', body: 'Progress for every story, the next open step, your usage and your files. Import what you already wrote.' },
];

const STEPS = [
  ['Start with what you have', 'Type one sentence, or import a .docx, Fountain or Final Draft file.'],
  ['Build with approval', 'Outline, cast, pages and plans arrive as proposals. Nothing changes until you say so.'],
  ['Leave with a package', 'Book or script, series bible, production packet and pitch drafts you can send.'],
];

const AUDIENCES = [
  ['Writer-producers', 'You wrote it and now you have to get it made. Draft the script, then see what the shoot asks of you.'],
  ['Novelists', 'Outline, draft, revise and write the query letter without pasting your book into a new chat each time.'],
  ['Small development teams', 'One place for the bible, the pages and the files, with version history.'],
];

const FAQS = [
  ['Who owns what I write?', 'You do. Export it whenever you like, and delete your account whenever you like.'],
  ['Will the AI overwrite my work?', 'No. Drafts, outlines and cast suggestions wait for your approval.'],
  ['What is an AI action?', 'One request the AI works on, such as a chat reply or a drafted scene. Bigger jobs that call a specialist count as two or three. The count resets at midnight UTC.'],
  ['Are the union numbers official?', 'No. They are planning estimates to help you prepare questions. Confirm the current agreement and rates with SAG-AFTRA before you hire.'],
  ['Can I keep using Final Draft?', 'Yes. Import .fdx or Fountain files, and export Fountain when you want to go back.'],
  ['Can I cancel?', 'Yes, any time, from Manage billing. You keep the plan until the end of the month you paid for.'],
];

const primary = 'rounded-lg bg-[#1E3A5F] px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-[#162C49] disabled:opacity-60';
const field = 'w-full rounded-lg border border-[#E5E0D5] bg-white px-3.5 py-2.5 text-sm focus:border-[#1E3A5F] focus:outline-none';
const h2 = 'font-editorial text-3xl font-semibold tracking-tight sm:text-4xl';
const wrap = 'mx-auto max-w-6xl px-6';

export function MarketingSite(props: MarketingSiteProps) {
  const { user, config, onEnterStudio } = props;
  const [idea, setIdea] = useState('');
  const [format, setFormat] = useState<ProjectFormat>('screenplay');
  const [shot, setShot] = useState(SHOTS[0]);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [contact, setContact] = useState({ name: '', email: '', projectType: 'Indie film', message: '' });
  const [news, setNews] = useState('');
  const [status, setStatus] = useState<{ form: 'contact' | 'news'; ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(form: 'contact' | 'news', fn: () => Promise<{ message: string }>, reset: () => void) {
    setBusy(true);
    setStatus(null);
    try {
      const res = await fn();
      setStatus({ form, ok: true, text: res.message });
      reset();
    } catch (err) {
      setStatus({ form, ok: false, text: err instanceof Error ? err.message : 'That did not send. Please try again.' });
    } finally {
      setBusy(false);
    }
  }

  const note = (form: 'contact' | 'news') =>
    status?.form === form && (
      <p role="status" className={`mt-2 text-xs font-medium ${status.ok ? 'text-[#1E6B45]' : 'text-[#9E2A2B]'}`}>{status.text}</p>
    );

  const planButton = (id: PlanTier) => {
    if (id === 'free') return user ? 'Open your studio' : 'Start free';
    if (!config?.billing) return 'Opening soon';
    return user?.plan === id ? 'Your plan' : `Choose ${PLANS[id].name}`;
  };

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#181715]">
      <header className="sticky top-0 z-30 border-b border-[#E5E0D5] bg-[#FAF8F4]/95 backdrop-blur-xs">
        <div className={`${wrap} flex items-center justify-between gap-4 py-3`}>
          <StoriLogo size="md" />
          <nav className="hidden items-center gap-6 text-sm text-[#5C5852] md:flex">
            <a href="#product" className="hover:text-[#181715]">Product</a>
            <a href="#pricing" className="hover:text-[#181715]">Pricing</a>
            <a href="/resources" onClick={(e) => { e.preventDefault(); props.onOpenResources(); }} className="hover:text-[#181715]">Resources</a>
            <a href="#faq" className="hover:text-[#181715]">FAQ</a>
          </nav>
          <div className="flex items-center gap-3">
            {!user && config?.accounts && (
              <button type="button" onClick={() => props.onOpenAuth('signin')} className="text-sm font-medium text-[#5C5852] hover:text-[#181715]">Sign in</button>
            )}
            <button type="button" onClick={() => onEnterStudio()} className="whitespace-nowrap rounded-lg bg-[#181715] px-4 py-2 text-sm font-medium text-white hover:bg-[#2F2D2A]">
              Open studio
            </button>
          </div>
        </div>
      </header>

      <main>
        <section className={`${wrap} pt-16 pb-10 text-center`}>
          <p className="text-sm font-medium text-[#1E3A5F]">For indie writers and producers</p>
          <h1 className="mx-auto mt-3 max-w-3xl font-editorial text-4xl font-semibold tracking-tight sm:text-6xl">Write the story. Plan the shoot.</h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-[#5C5852]">
            Stori takes one idea to a draft, a cast, a series bible and a union-aware production plan. The AI proposes. You decide.
          </p>
          <form
            onSubmit={(e) => { e.preventDefault(); onEnterStudio(format, idea.trim() || undefined); }}
            className="mx-auto mt-8 max-w-2xl rounded-2xl border border-[#D8D1C4] bg-white p-3 text-left shadow-sm"
          >
            <label htmlFor="idea" className="sr-only">Your story idea</label>
            <textarea id="idea" rows={3} value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="A projectionist finds a reel that was never supposed to exist..." className="w-full resize-none bg-transparent px-2 py-1 text-base focus:outline-none" />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select value={format} onChange={(e) => setFormat(e.target.value as ProjectFormat)} aria-label="Format" className="rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-3 py-2 text-sm">
                <option value="screenplay">Screenplay</option>
                <option value="manuscript">Novel</option>
                <option value="series-bible">Series</option>
                <option value="production">Production plan</option>
              </select>
              <button type="submit" className={`${primary} inline-flex items-center gap-2`}>Start this story <ArrowRight className="h-4 w-4" /></button>
            </div>
          </form>
          <p className="mt-3 text-xs text-[#5C5852]">No card needed. {GUEST_DAILY_AI_ACTIONS} free AI actions a day without an account.</p>
        </section>

        <section id="product" className={`${wrap} scroll-mt-20 pb-20`}>
          <div role="tablist" className="flex flex-wrap justify-center gap-2">
            {SHOTS.map((s) => (
              <button key={s.id} type="button" role="tab" aria-selected={shot.id === s.id} onClick={() => setShot(s)} className={`rounded-full px-4 py-2 text-sm font-medium ${shot.id === s.id ? 'bg-[#181715] text-white' : 'border border-[#D8D1C4] bg-white text-[#5C5852]'}`}>
                {s.label}
              </button>
            ))}
          </div>
          <div className="mt-5 text-center">
            <h2 className="font-editorial text-2xl font-semibold">{shot.title}</h2>
            <p className="mx-auto mt-1 max-w-xl text-sm text-[#5C5852]">{shot.body}</p>
          </div>
          <img src={`/screens/${shot.id}.jpg`} alt={`Stori ${shot.label} screen`} width={1280} height={800} className="mt-6 w-full rounded-2xl border border-[#D8D1C4] shadow-lg" />
        </section>

        <section className="border-y border-[#E5E0D5] bg-[#181715] py-16 text-[#FAF8F4]">
          <div className={wrap}>
            <h2 className={h2}>From blank page to something you can send</h2>
            <ol className="mt-10 grid gap-6 md:grid-cols-3">
              {STEPS.map(([title, body], i) => (
                <li key={title} className="rounded-xl border border-white/15 bg-white/5 p-6">
                  <span className="font-mono text-xs text-[#C8C0B4]">0{i + 1}</span>
                  <h3 className="mt-2 font-editorial text-xl font-semibold text-white">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#C8C0B4]">{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className={`${wrap} py-20`}>
          <h2 className={h2}>Who it is for</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {AUDIENCES.map(([title, body]) => (
              <div key={title} className="rounded-xl border border-[#E5E0D5] bg-white p-6">
                <h3 className="font-editorial text-xl font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5C5852]">{body}</p>
              </div>
            ))}
          </div>
          <h3 className="mt-12 text-sm font-semibold text-[#5C5852]">Open a sample project, no account needed</h3>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {([
              ['proj_glass_meridian', 'manuscript', 'The Glass Meridian', 'Literary mystery novel'],
              ['proj_palace_rain', 'screenplay', 'Last Reel at the Palace', 'Neo-noir feature screenplay'],
            ] as const).map(([id, tab, title, sub], i) => (
              <button key={id} type="button" onClick={() => props.onOpenSampleProject(id, tab)} className="flex items-center gap-4 rounded-xl border border-[#E5E0D5] bg-white p-3 text-left hover:border-[#1E3A5F]">
                <img src={GALLERY_COVERS[i].url} alt="" loading="lazy" className="h-24 w-16 rounded object-cover" />
                <span>
                  <span className="block font-editorial text-lg font-semibold">{title}</span>
                  <span className="text-xs text-[#5C5852]">{sub}</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <section id="pricing" className="scroll-mt-20 border-t border-[#E5E0D5] bg-[#F2EFE9]/60 py-20">
          <div className={wrap}>
            <h2 className={`${h2} text-center`}>Simple monthly pricing</h2>
            <p className="mt-3 text-center text-sm text-[#5C5852]">US dollars. Cancel any time.</p>
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {Object.values(PLANS).map((plan) => (
                <div key={plan.id} className={`flex flex-col rounded-2xl bg-white p-7 ${plan.id === 'pro' ? 'border-2 border-[#1E3A5F]' : 'border border-[#E5E0D5]'}`}>
                  <h3 className="font-editorial text-2xl font-semibold">{plan.name}</h3>
                  <p className="text-xs text-[#5C5852]">{plan.audience}</p>
                  <p className="mt-4 font-mono text-4xl font-semibold tabular-nums">
                    ${plan.priceMonthly}<span className="text-sm font-normal text-[#5C5852]">/month</span>
                  </p>
                  <ul className="mt-5 flex-1 space-y-2.5 border-t border-[#E5E0D5] pt-5 text-sm">
                    {[`${plan.dailyAiActions} AI actions a day`, `${plan.storageLabel} file storage`, ...plan.features].map((f) => (
                      <li key={f} className="flex gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A5F]" />{f}</li>
                    ))}
                  </ul>
                  <button type="button" disabled={plan.id !== 'free' && (!config?.billing || user?.plan === plan.id)} onClick={() => props.onChoosePlan(plan.id)} className={`${primary} mt-6`}>
                    {planButton(plan.id)}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-6 py-20">
          <h2 className={`${h2} text-center`}>Questions</h2>
          <div className="mt-8 divide-y divide-[#E5E0D5] rounded-2xl border border-[#E5E0D5] bg-white">
            {FAQS.map(([q, a], i) => (
              <div key={q} className="px-6 py-4">
                <button type="button" aria-expanded={openFaq === i} onClick={() => setOpenFaq(openFaq === i ? null : i)} className="flex w-full items-center justify-between gap-4 text-left font-editorial text-lg font-semibold">
                  {q}
                  <ChevronDown className={`h-4 w-4 shrink-0 ${openFaq === i ? 'rotate-180' : ''}`} />
                </button>
                {openFaq === i && <p className="mt-2 text-sm leading-relaxed text-[#5C5852]">{a}</p>}
              </div>
            ))}
          </div>
        </section>

        {config?.forms && (
          <section id="contact" className="border-t border-[#E5E0D5] py-20">
            <div className={`${wrap} grid gap-10 md:grid-cols-2`}>
              <div>
                <h2 className={h2}>Tell us what you are making</h2>
                <p className="mt-3 text-sm text-[#5C5852]">Questions, team needs or something missing. We read every note.</p>
                <form className="mt-8" onSubmit={(e) => { e.preventDefault(); void send('news', () => storiApi.subscribeNewsletter(news), () => setNews('')); }}>
                  <label htmlFor="news" className="text-xs font-medium">Occasional craft and production notes by email</label>
                  <div className="mt-2 flex gap-2">
                    <input id="news" type="email" required value={news} onChange={(e) => setNews(e.target.value)} placeholder="you@example.com" className={field} />
                    <button type="submit" disabled={busy} className="rounded-lg bg-[#181715] px-4 text-sm font-medium text-white">Join</button>
                  </div>
                  {note('news')}
                </form>
              </div>
              <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void send('contact', () => storiApi.submitContact(contact), () => setContact({ ...contact, message: '' })); }}>
                <input required aria-label="Your name" placeholder="Your name" value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} className={field} />
                <input required type="email" aria-label="Email" placeholder="Email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} className={field} />
                <select aria-label="Project type" value={contact.projectType} onChange={(e) => setContact({ ...contact, projectType: e.target.value })} className={field}>
                  <option>Indie film</option>
                  <option>Novel</option>
                  <option>Series</option>
                  <option>Production company or team</option>
                </select>
                <textarea required minLength={10} rows={4} aria-label="Message" placeholder="What are you working on?" value={contact.message} onChange={(e) => setContact({ ...contact, message: e.target.value })} className={field} />
                <button type="submit" disabled={busy} className={primary}>Send message</button>
                {note('contact')}
              </form>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-[#E5E0D5] py-10">
        <div className={`${wrap} flex flex-wrap items-center justify-between gap-4 text-xs text-[#5C5852]`}>
          <p>© {new Date().getFullYear()} Stori. Your stories belong to you.</p>
          <div className="flex gap-5">
            <button type="button" onClick={() => props.onOpenLegal('terms')} className="hover:text-[#181715]">Terms</button>
            <button type="button" onClick={() => props.onOpenLegal('privacy')} className="hover:text-[#181715]">Privacy</button>
            <a href="/resources" onClick={(e) => { e.preventDefault(); props.onOpenResources(); }} className="hover:text-[#181715]">Resources</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
