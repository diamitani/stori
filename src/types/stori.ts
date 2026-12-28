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
  /** Manual workflow checklist decisions, keyed by task key (see src/lib/workflow.ts). */
  workflow?: Record<string, WorkflowTaskState>;
  updatedAt: string;
}

// ---------------- Guided workflow ----------------

export type WorkflowStatus = 'todo' | 'in_progress' | 'done' | 'skipped';

export interface WorkflowTaskState {
  status: WorkflowStatus;
  notes?: string;
  updatedAt: string;
}

export interface EvaluatedWorkflowTask {
  key: string;
  stage: string;
  title: string;
  why: string;
  doneWhen: string;
  guides: string[];
  prompt: string;
  status: WorkflowStatus;
  /** manual = the writer set it; auto = Stori detected it in the project. */
  source: 'manual' | 'auto' | 'none';
  autoDetectable: boolean;
  notes: string;
}

export interface WorkflowStageResult {
  key: string;
  title: string;
  tasks: EvaluatedWorkflowTask[];
  done: number;
  total: number;
}

export interface EvaluatedWorkflow {
  format: ProjectFormat;
  stages: WorkflowStageResult[];
  done: number;
  total: number;
  percent: number;
  currentStage: string;
  next: (EvaluatedWorkflowTask & { stageTitle: string }) | null;
}

// ---------------- Workspace (files, versions, documents) ----------------

export type AssetKind =
  | 'manuscript'
  | 'screenplay'
  | 'reference'
  | 'research'
  | 'contract'
  | 'image'
  | 'audio'
  | 'video'
  | 'export'
  | 'other';

export interface WorkspaceAsset {
  id: string;
  projectId: string;
  kind: AssetKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  notes: string;
  createdAt: string;
}

export interface StorageSnapshot {
  usedBytes: number;
  limitBytes: number;
  maxFileBytes: number;
}

export type VersionSource = 'autosave' | 'manual' | 'agent' | 'restore' | 'import';

export interface ProjectVersionSummary {
  id: string;
  projectId: string;
  label: string;
  source: VersionSource;
  wordCount: number;
  createdAt: string;
}

export type DocumentKind = 'template' | 'agent' | 'pitch' | 'legal' | 'note' | 'other';

export interface WorkspaceDocument {
  id: string;
  projectId: string;
  title: string;
  kind: DocumentKind;
  templateSlug: string | null;
  body: string;
  status: 'draft' | 'final';
  createdAt: string;
  updatedAt: string;
}

export interface ActivityEntry {
  id: string;
  projectId: string | null;
  action: string;
  detail: Record<string, unknown>;
  createdAt: string;
}

export type PlanTier = 'free' | 'pro' | 'studio';

export interface UserAccount {
  /** True only for addresses listed in the ADMIN_EMAILS env var. */
  isAdmin?: boolean;
  id: string;
  name: string;
  email: string;
  role: string;
  plan: PlanTier;
  createdAt: string;
}

export interface UsageSnapshot {
  plan: PlanTier | 'guest';
  used: number;
  limit: number;
  remaining: number;
  resetsAt: string;
}

// ---------------- Resources library ----------------

export type ResourceKind = 'article' | 'template' | 'doc';

export interface ResourceSummary {
  slug: string;
  kind: ResourceKind;
  title: string;
  summary: string;
  category: string;
  tags: string[];
  readingMinutes: number;
  updated: string;
  sources: { label: string; url: string }[];
}

export interface ResourceDocument extends ResourceSummary {
  body: string; // markdown
}

// ---------------- Showrunner agent ----------------

export interface AgentChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AgentStep {
  tool: string;
  label: string;
  input: Record<string, unknown>;
  ok: boolean;
  summary: string;
  durationMs: number;
}

export interface AgentProposal {
  id: string;
  label: string;
  description: string;
  patch: Partial<
    Pick<StoryProject, 'title' | 'logline' | 'synopsis' | 'themes' | 'outline' | 'characters' | 'seriesBible'>
  >;
}

export interface AgentDocument {
  id: string;
  title: string;
  markdown: string;
  templateSlug?: string;
  /** Set when the document was saved to the writer's workspace automatically. */
  savedDocumentId?: string;
}

export interface AgentReply {
  runId: string;
  reply: string;
  steps: AgentStep[];
  citations: { slug: string; title: string; kind: ResourceKind }[];
  proposals: AgentProposal[];
  documents: AgentDocument[];
  approvals: StagedDraftApproval[];
  usage: UsageSnapshot;
  model: { provider: string; model: string; inputTokens: number; outputTokens: number };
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
