/**
 * Plans, prices and limits. Change numbers here and nowhere else:
 * the server enforces them and the website displays them.
 */
import type { PlanTier } from '../types/stori';

export interface Plan {
  id: PlanTier;
  name: string;
  audience: string;
  priceMonthly: number; // USD
  dailyAiActions: number;
  storageBytes: number;
  storageLabel: string;
  features: string[];
}

const MB = 1024 * 1024;

export const GUEST_DAILY_AI_ACTIONS = 3;

/** Hard ceiling per day across ALL guests and free users, to protect the AI bill. */
export const DEFAULT_FREE_TIER_DAILY_CAP = 300;

export const PLANS: Record<PlanTier, Plan> = {
  free: {
    id: 'free',
    name: 'Free',
    audience: 'Try it on a real idea',
    priceMonthly: 0,
    dailyAiActions: 10,
    storageBytes: 250 * MB,
    storageLabel: '250 MB',
    features: ['All writing rooms', 'Skills and resource library', 'EPUB, PDF and Fountain export'],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    audience: 'For a writer with a project to finish',
    priceMonthly: 19,
    dailyAiActions: 100,
    storageBytes: 10 * 1024 * MB,
    storageLabel: '10 GB',
    features: ['Everything in Free', 'Room for scripts, decks and reference files'],
  },
  studio: {
    id: 'studio',
    name: 'Studio',
    audience: 'For producers running several projects',
    priceMonthly: 49,
    dailyAiActions: 300,
    storageBytes: 100 * 1024 * MB,
    storageLabel: '100 GB',
    features: ['Everything in Pro', 'The highest daily AI limit', 'Space for several projects and their files'],
  },
};
