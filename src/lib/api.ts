import type {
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
  UserAccount,
} from '../types/stori';

async function requestJson<T>(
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
  const response = await fetch(url, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Something went wrong. Please try again.');
  }
  return data as T;
}

export const storiApi = {
  signUp(payload: { name: string; email: string; password: string; role: string }) {
    return requestJson<{ user: UserAccount; token: string }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  signIn(payload: { email: string; password: string }) {
    return requestJson<{ user: UserAccount; token: string }>('/api/auth/signin', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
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

  confirmApproval(approvalId: string, token?: string | null) {
    return requestJson<{ approved: boolean }>(
      `/api/studio/approvals/${encodeURIComponent(approvalId)}/confirm`,
      { method: 'POST' },
      token
    );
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
