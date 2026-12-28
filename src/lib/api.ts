import type {
  AgentChatMessage,
  AgentReply,
  Chapter,
  CharacterProfile,
  OutlineBeat,
  ProductionPlan,
  SagAftraAgreement,
  SagAftraRepository,
  ScreenplayScene,
  SeriesBible,
  StagedDraftApproval,
  StoryProject,
  ResourceDocument,
  ResourceKind,
  ResourceSummary,
  UsageSnapshot,
  UserAccount,
  ActivityEntry,
  AssetKind,
  ProjectVersionSummary,
  StorageSnapshot,
  WorkspaceAsset,
  WorkspaceDocument,
} from '../types/stori';

export interface AuthResponse {
  user: UserAccount;
  token: string | null;
  expiresAt: number | null;
  needsEmailConfirmation: boolean;
}

/**
 * Session handling: the access token lives in memory only; the refresh token is an
 * httpOnly cookie the browser sends to /api/auth/refresh. When any request gets a 401,
 * we refresh once and retry, then tell the app about the new token.
 */
let refreshInFlight: Promise<AuthResponse | null> | null = null;
let sessionListener: ((session: AuthResponse | null) => void) | null = null;

export function onSessionRefreshed(listener: (session: AuthResponse | null) => void) {
  sessionListener = listener;
}

export function refreshSession(): Promise<AuthResponse | null> {
  if (!refreshInFlight) {
    refreshInFlight = fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' })
      .then(async (r) => (r.status === 200 ? ((await r.json()) as AuthResponse) : null))
      .catch(() => null)
      .then((session) => {
        sessionListener?.(session);
        return session;
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

export async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  let response = await fetch(url, { ...options, headers, credentials: 'same-origin' });
  if (response.status === 401 && token && !url.startsWith('/api/auth/')) {
    const session = await refreshSession();
    if (session?.token) {
      headers.Authorization = `Bearer ${session.token}`;
      response = await fetch(url, { ...options, headers, credentials: 'same-origin' });
    }
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Something went wrong. Please try again.');
  }
  return data as T;
}

export const storiApi = {
  signUp(payload: { name: string; email: string; password: string; role: string }) {
    return requestJson<AuthResponse>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  signIn(payload: { email: string; password: string }) {
    return requestJson<AuthResponse>('/api/auth/signin', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  signOut(token?: string | null) {
    return requestJson<{ ok: boolean }>('/api/auth/signout', { method: 'POST' }, token);
  },

  requestPasswordReset(email: string) {
    return requestJson<{ ok: boolean; message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  getUsage(token?: string | null) {
    return requestJson<UsageSnapshot>('/api/usage', { method: 'GET' }, token);
  },

  agentChat(payload: { project: StoryProject; messages: AgentChatMessage[] }, token?: string | null) {
    return requestJson<AgentReply>('/api/agent/chat', { method: 'POST', body: JSON.stringify(payload) }, token);
  },

  listResources(kind?: ResourceKind) {
    return requestJson<{ resources: ResourceSummary[] }>(`/api/resources${kind ? `?kind=${kind}` : ''}`);
  },

  getResource(slug: string) {
    return requestJson<{ resource: ResourceDocument }>(`/api/resources/${encodeURIComponent(slug)}`);
  },

  searchResources(q: string) {
    return requestJson<{
      hits: { slug: string; title: string; kind: ResourceKind; heading: string; excerpt: string }[];
    }>(`/api/resources/search?q=${encodeURIComponent(q)}`);
  },

  updateProfile(token: string, payload: { name?: string; role?: string }) {
    return requestJson<{ user: UserAccount }>(
      '/api/auth/me',
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    );
  },

  listSyncedProjects(token: string) {
    return requestJson<{ projects: StoryProject[] }>('/api/projects', { method: 'GET' }, token);
  },

  saveSyncedProject(token: string, project: StoryProject) {
    return requestJson<{ project: StoryProject }>(
      `/api/projects/${encodeURIComponent(project.id)}`,
      { method: 'PUT', body: JSON.stringify({ project }) },
      token
    );
  },

  deleteSyncedProject(token: string, projectId: string) {
    return requestJson<{ ok: boolean }>(
      `/api/projects/${encodeURIComponent(projectId)}`,
      { method: 'DELETE' },
      token
    );
  },

  getSagAftraRepository() {
    return requestJson<SagAftraRepository>('/api/sag-aftra/repository');
  },

  classifySagAftra(payload: {
    totalBudget: number;
    estimatedRuntimeMinutes: number;
    distributionType: 'theatrical' | 'new-media';
    shootDays: number;
    principalCastCount: number;
  }) {
    return requestJson<{
      agreement: SagAftraAgreement;
      estimatedCastScaleTotal: number;
      estimatedPensionHealth: number;
      pensionHealthRate: number;
    }>('/api/sag-aftra/classify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  generateArchitecture(
    payload: { premise: string; genre: string; tone: string; primaryFormat: string },
    token?: string | null
  ) {
    return requestJson<{
      title: string;
      logline: string;
      synopsis: string;
      themes: string[];
      outline: OutlineBeat[];
    }>('/api/studio/architecture', { method: 'POST', body: JSON.stringify(payload) }, token);
  },

  generateCharacters(project: StoryProject, token?: string | null) {
    return requestJson<{ characters: CharacterProfile[] }>(
      '/api/studio/characters',
      { method: 'POST', body: JSON.stringify({ project }) },
      token
    );
  },

  generateSeriesBible(project: StoryProject, token?: string | null) {
    return requestJson<{ seriesBible: SeriesBible }>(
      '/api/studio/series-bible',
      { method: 'POST', body: JSON.stringify({ project }) },
      token
    );
  },

  designCoverArt(
    payload: {
      title: string;
      genre: string;
      tone: string;
      logline: string;
      artDirectionPrompt: string;
      palette: string;
    },
    token?: string | null
  ) {
    return requestJson<{ svgMarkup: string; artNotes: string }>(
      '/api/studio/cover-art',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },

  draftChapter(
    payload: {
      project: StoryProject;
      chapterNumber: number;
      beatHint?: string;
      revisionNotes?: string;
      requireApproval?: boolean;
    },
    token?: string | null
  ) {
    return requestJson<{
      status: 'awaiting_approval' | 'completed';
      chapter: Chapter;
      approval?: StagedDraftApproval;
    }>('/api/studio/chapters/draft', { method: 'POST', body: JSON.stringify(payload) }, token);
  },

  draftScene(
    payload: {
      project: StoryProject;
      sceneNumber: number;
      sceneGoal?: string;
      revisionNotes?: string;
      requireApproval?: boolean;
    },
    token?: string | null
  ) {
    return requestJson<{
      status: 'awaiting_approval' | 'completed';
      scene: ScreenplayScene;
      approval?: StagedDraftApproval;
    }>('/api/studio/scenes/draft', { method: 'POST', body: JSON.stringify(payload) }, token);
  },

  generateProductionPlan(
    payload: {
      project: StoryProject;
      revisionNotes?: string;
      requireApproval?: boolean;
    },
    token?: string | null
  ) {
    return requestJson<{
      status: 'awaiting_approval' | 'completed';
      productionPlan: ProductionPlan;
      approval?: StagedDraftApproval;
    }>('/api/studio/production-plan', { method: 'POST', body: JSON.stringify(payload) }, token);
  },

  confirmApproval(approvalId: string, token?: string | null, meta?: { projectId: string; toolName: string }) {
    return requestJson<{ approved: boolean }>(
      `/api/studio/approvals/${encodeURIComponent(approvalId)}/confirm`,
      { method: 'POST', body: JSON.stringify(meta || {}) },
      token
    );
  },

  // ---------------------------------------------------------------- workspace
  getWorkspace(projectId: string, token: string) {
    return requestJson<{
      mode: 'supabase' | 'local';
      storage: StorageSnapshot;
      assets: WorkspaceAsset[];
      versions: ProjectVersionSummary[];
      documents: WorkspaceDocument[];
      activity: ActivityEntry[];
    }>(`/api/projects/${encodeURIComponent(projectId)}/workspace`, { method: 'GET' }, token);
  },

  /** Uploads a file: get a signed link, send the bytes straight to storage, then confirm. */
  async uploadAsset(projectId: string, file: File, kind: AssetKind, token: string, notes = '') {
    const pid = encodeURIComponent(projectId);
    const prep = await requestJson<{ ticket: string; uploadUrl: string; headers: Record<string, string> }>(
      `/api/projects/${pid}/assets/upload-url`,
      { method: 'POST', body: JSON.stringify({ fileName: file.name, mimeType: file.type, sizeBytes: file.size, kind }) },
      token
    );
    const put = await fetch(prep.uploadUrl, { method: 'PUT', headers: prep.headers, body: file });
    if (!put.ok) throw new Error('The upload did not finish. Check your connection and try again.');
    return requestJson<{ asset: WorkspaceAsset }>(
      `/api/projects/${pid}/assets`,
      { method: 'POST', body: JSON.stringify({ ticket: prep.ticket, notes }) },
      token
    );
  },

  assetDownloadUrl(assetId: string, token: string) {
    return requestJson<{ url: string }>(`/api/assets/${encodeURIComponent(assetId)}/download-url`, { method: 'GET' }, token);
  },

  deleteAsset(assetId: string, token: string) {
    return requestJson<{ ok: boolean }>(`/api/assets/${encodeURIComponent(assetId)}`, { method: 'DELETE' }, token);
  },

  saveVersion(project: StoryProject, token: string, label: string, source: 'manual' | 'agent' | 'import' = 'manual') {
    return requestJson<{ version: ProjectVersionSummary }>(
      `/api/projects/${encodeURIComponent(project.id)}/versions`,
      { method: 'POST', body: JSON.stringify({ project, label, source }) },
      token
    );
  },

  restoreVersion(versionId: string, current: StoryProject, token: string) {
    return requestJson<{ project: StoryProject; version: ProjectVersionSummary }>(
      `/api/versions/${encodeURIComponent(versionId)}/restore`,
      { method: 'POST', body: JSON.stringify({ current }) },
      token
    );
  },

  createDocument(projectId: string, doc: Partial<WorkspaceDocument>, token: string) {
    return requestJson<{ document: WorkspaceDocument }>(
      `/api/projects/${encodeURIComponent(projectId)}/documents`,
      { method: 'POST', body: JSON.stringify(doc) },
      token
    );
  },

  updateDocument(docId: string, doc: Partial<WorkspaceDocument>, token: string) {
    return requestJson<{ document: WorkspaceDocument }>(
      `/api/documents/${encodeURIComponent(docId)}`,
      { method: 'PATCH', body: JSON.stringify(doc) },
      token
    );
  },

  deleteDocument(docId: string, token: string) {
    return requestJson<{ ok: boolean }>(`/api/documents/${encodeURIComponent(docId)}`, { method: 'DELETE' }, token);
  },

  subscribeNewsletter(email: string) {
    return requestJson<{ ok: boolean; message: string }>('/api/marketing/newsletter', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  submitContact(payload: {
    name: string;
    email: string;
    projectType: string;
    message: string;
  }) {
    return requestJson<{ ok: boolean; referenceId: string; message: string }>(
      '/api/marketing/contact',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },
};

export interface SiteConfig {
  accounts: boolean;
  billing: boolean;
  forms: boolean;
  supportEmail: string | null;
}

export interface SkillSummary {
  id: string;
  name: string;
  description: string;
  category: string;
  starter: string;
}

export interface AdminOverview {
  users: {
    total: number;
    byPlan: { free: number; pro: number; studio: number };
    recent: { name: string; email: string; plan: string; createdAt: string }[];
  };
  estimatedMrr: number;
  ai: { today: { actions: number; tokens: number }; last30Days: { actions: number; tokens: number } };
  inquiries: { name: string; email: string; projectType: string; message: string; createdAt: string }[];
  subscribers: number;
  alerts: { action: string; createdAt: string }[];
  truncated: boolean;
}

const post = (body?: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body || {}) });

export const platformApi = {
  config: () => requestJson<SiteConfig>('/api/config'),
  skills: () => requestJson<{ skills: SkillSummary[] }>('/api/skills'),
  usage: (token: string | null) => requestJson<UsageSnapshot>('/api/usage', {}, token),
  overview: (token: string) =>
    requestJson<{ usage: UsageSnapshot; storage: StorageSnapshot }>('/api/account/overview', {}, token),
  checkout: (token: string, plan: 'pro' | 'studio') =>
    requestJson<{ url: string }>('/api/billing/checkout', post({ plan }), token),
  portal: (token: string) => requestJson<{ url: string }>('/api/billing/portal', post(), token),
  exportAccount: (token: string) => requestJson<Record<string, unknown>>('/api/account/export', {}, token),
  deleteAccount: (token: string, confirmEmail: string) =>
    requestJson<{ ok: true }>('/api/account', { method: 'DELETE', body: JSON.stringify({ confirmEmail }) }, token),
  admin: (token: string) => requestJson<AdminOverview>('/api/admin/overview', {}, token),
};
