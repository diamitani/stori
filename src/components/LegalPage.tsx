/** Terms and Privacy. DRAFT: have someone qualified review these before charging money. */
import React from 'react';
import { PLANS } from '../lib/plans';
import { StoriLogo } from './StoriLogo';

type Section = [string, string];

const TERMS: Section[] = [
  ['The service', 'Stori is a writing and production planning tool with AI assistance. You must be at least 16 and keep your sign-in details private.'],
  ['Your work', 'You keep all rights to what you write and upload. You give Stori permission to store and process it only to run the service for you.'],
  ['AI output', 'AI can be wrong or similar to existing work. Check it before you rely on it. Union tiers, rates and budgets are estimates, and nothing here is legal, tax or financial advice. Confirm with the union and a qualified professional.'],
  ['Plans and billing', `Paid plans (Pro $${PLANS.pro.priceMonthly} and Studio $${PLANS.studio.priceMonthly} per month, in US dollars) renew monthly until cancelled. Cancel any time from "Manage billing"; access continues to the end of the paid period. Refunds are considered case by case. Daily AI limits apply and may change with notice.`],
  ['Fair use', 'Do not use Stori to break the law, infringe others, create a likeness of a real performer without consent, or attack or overload the service. We may suspend accounts that do.'],
  ['Ending', 'You can delete your account at any time from your dashboard. The service is provided as is, and our liability is limited to what you paid in the last 12 months.'],
];

const PRIVACY: Section[] = [
  ['What we collect', 'Your name, email and role; the stories, files and documents you save; how many AI actions you use; and a scrambled (hashed) form of your IP address to enforce limits. Payment card details go to Stripe and never reach Stori.'],
  ['In your browser', 'Stories are also saved in your browser storage, and one secure cookie keeps you signed in. We use Google Analytics, which sets its own cookies, to measure visits.'],
  ['Who processes it', 'Supabase (accounts and storage), Google (visit analytics), Vercel (hosting and AI routing), Stripe (payments), the AI model provider that answers your request, and Agent37 if project analysis in a sandbox is turned on. Only the text needed for a request is sent to a model provider.'],
  ['Training', 'Stori does not use your work to train AI models. Model providers handle requests under their own terms.'],
  ['Your choices', 'Download your data or delete your account from your dashboard. Deleting removes your stories, files and chat history. Usage counts are kept without your identity, and payment records are kept as the law requires.'],
];

export function LegalPage({ page, supportEmail, onHome }: { page: 'terms' | 'privacy'; supportEmail: string | null; onHome: () => void }) {
  const sections = page === 'terms' ? TERMS : PRIVACY;
  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#181715]">
      <div className="mx-auto max-w-2xl px-6 py-10">
        <button type="button" onClick={onHome} aria-label="Return to Stori home">
          <StoriLogo size="md" />
        </button>
        <h1 className="mt-8 font-editorial text-4xl font-semibold">{page === 'terms' ? 'Terms of Service' : 'Privacy Policy'}</h1>
        <p className="mt-2 text-xs text-[#5C5852]">Draft, last updated 28 December 2026. Under review.</p>
        {sections.map(([title, body]) => (
          <section key={title} className="mt-6">
            <h2 className="font-editorial text-xl font-semibold">{title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#3F3C37]">{body}</p>
          </section>
        ))}
        <p className="mt-8 text-sm">
          Questions: {supportEmail ? <a className="underline" href={`mailto:${supportEmail}`}>{supportEmail}</a> : 'use the contact form on the home page.'}
        </p>
      </div>
    </div>
  );
}
