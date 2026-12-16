export type ProjectFormat = 'manuscript' | 'screenplay' | 'production' | 'series-bible';

export type CastingTier =
  | 'Principal Lead'
  | 'Supporting Principal'
  | 'Day Player'
  | 'Recurring Guest';

export interface CharacterProfile {
  id: string;
  name: string;
  role: string;
  castingTier: CastingTier;
  ageRange: string;
  goal: string;
  flaw: string;
  arc: string;
  voiceNotes: string;
  relationships: string;
}

export interface OutlineBeat {
  id: string;
  act: 'Act I' | 'Act II' | 'Act III';
  title: string;
  summary: string;
  stakes: string;
}

export interface Chapter {
  id: string;
  number: number;
  title: string;
  summary: string;
  content: string;
  status: 'draft' | 'approved';
}

export type ScreenplayBlockType =
  | 'slugline'
  | 'action'
  | 'character'
  | 'parenthetical'
  | 'dialogue'
  | 'transition';

export interface ScreenplayBlock {
  id: string;
  type: ScreenplayBlockType;
  text: string;
}

export interface ScreenplayScene {
  id: string;
  sceneNumber: number;
  heading: string;
  summary: string;
  location: string;
  timeOfDay: string;
  estimatedPages: number;
  blocks: ScreenplayBlock[];
  status: 'draft' | 'approved';
}

export interface SeriesBible {
  worldPremise: string;
  worldRules: string[];
  keyLocations: { name: string; atmosphere: string; dramaticPurpose: string }[];
  toneComparables: string[];
  seasonArc: string;
}

export interface ProductionPlan {
  distributionType: 'theatrical' | 'new-media';
  totalBudget: number;
  shootDays: number;
  principalCastCount: number;
  estimatedRuntimeMinutes: number;
  recommendedAgreementId: string;
  recommendedAgreementName: string;
  estimatedCastScaleTotal: number;
  estimatedPensionHealth: number;
  executiveSummary: string;
  scheduleMilestones: { phase: string; duration: string; focus: string }[];
  aiConsentChecklist: {
    id: string;
    title: string;
    requirement: string;
    completed: boolean;
  }[];
  signatorySteps: string[];
  status: 'draft' | 'approved';
}

export interface CoverArtConfig {
  mode: 'gallery' | 'ai-svg' | 'upload' | 'typographic';
  imageUrl?: string;
  svgMarkup?: string;
  palette: 'parchment-indigo' | 'noir-slate' | 'ivory-oxblood' | 'forest-linen';
  authorName: string;
  subtitle: string;
  artDirectionPrompt: string;
}

export interface StoryProject {
  id: string;
  title: string;
  premise: string;
  genre: string;
  tone: string;
  primaryFormat: ProjectFormat;
  logline: string;
  synopsis: string;
  themes: string[];
  outline: OutlineBeat[];
  chapters: Chapter[];
  scenes: ScreenplayScene[];
  characters: CharacterProfile[];
  seriesBible: SeriesBible;
  productionPlan: ProductionPlan;
  coverArt: CoverArtConfig;
  updatedAt: string;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
}

export interface StagedDraftApproval {
  approvalId: string;
  agentSlug: string;
  toolName: string;
  friendlyTitle: string;
  summary: string;
  payload: unknown;
  createdAt: string;
}

export interface SagAftraAgreement {
  id: string;
  name: string;
  code: string;
  minBudget: number;
  maxBudget: number;
  maxRuntimeMinutes: number | null;
  dayRate: number;
  weeklyRate: number | null;
  payTerms: string;
  backgroundCoverage: string;
  distributionScope: string;
  keyRequirements: string[];
}

export interface SagAftraRepository {
  version: string;
  source: string;
  lastReviewed: string;
  disclaimer: string;
  pensionAndHealthRate: number;
  agreements: SagAftraAgreement[];
  aiConsentGuidelines: {
    id: string;
    title: string;
    category: string;
    rule: string;
    requiredAction: string;
  }[];
  screenplayStandards: {
    font: string;
    pageRule: string;
    margins: string;
    elements: string[];
    lengthBenchmarks: Record<string, string>;
  };
  signatoryChecklist: string[];
}
