import crypto from 'crypto';
import type { StoryProject } from '../src/types/stori.ts';

interface SupabaseConfig {
  url: string;
  serviceRoleKey: string;
}

export interface StudioInquiry {
  id: string;
  name: string;
  email: string;
  projectType: string;
  message: string;
  createdAt: string;
}

const memoryProjectsByUser = new Map<string, Map<string, StoryProject>>();
const memorySubscribers = new Set<string>();
const memoryInquiries: StudioInquiry[] = [];

function getSupabaseConfig(): SupabaseConfig | null {
  const url = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return null;
    return { url: parsed.origin, serviceRoleKey };
  } catch {
    return null;
  }
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

async function supabaseFetch(
  cfg: SupabaseConfig,
  endpoint: string,
  init: RequestInit
): Promise<Response> {
  return fetch(`${cfg.url}/rest/v1/${endpoint}`, {
    ...init,
    headers: {
      apikey: cfg.serviceRoleKey,
      Authorization: `Bearer ${cfg.serviceRoleKey}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
}

export async function listUserProjects(userId: string): Promise<StoryProject[]> {
  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const encodedId = encodeURIComponent(userId);
      const res = await supabaseFetch(
        cfg,
        `stori_projects?user_id=eq.${encodedId}&order=updated_at.desc`,
        { method: 'GET' }
      );
      if (res.ok) {
        const rows = (await res.json()) as { payload: StoryProject }[];
        return rows.map((r) => r.payload);
      }
    } catch {
      // Fall back cleanly to local server store when upstream Supabase is unreachable.
    }
  }
  const map = memoryProjectsByUser.get(userId);
  if (!map) return [];
  return Array.from(map.values()).sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export async function upsertUserProject(userId: string, project: StoryProject): Promise<StoryProject> {
  const updated: StoryProject = {
    ...project,
    updatedAt: new Date().toISOString(),
  };

  let map = memoryProjectsByUser.get(userId);
  if (!map) {
    map = new Map<string, StoryProject>();
    memoryProjectsByUser.set(userId, map);
  }
  map.set(updated.id, updated);

  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const res = await supabaseFetch(cfg, 'stori_projects?on_conflict=user_id,id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify({
          id: updated.id,
          user_id: userId,
          title: updated.title,
          primary_format: updated.primaryFormat,
          payload: updated,
          updated_at: updated.updatedAt,
        }),
      });
      if (!res.ok) throw new Error(`Supabase returned ${res.status}`);
    } catch (err) {
      // Tell the caller so the browser keeps its local copy and retries, instead of
      // believing the story is safely saved when it is not.
      console.error('[projects] save failed:', err instanceof Error ? err.message : err);
      throw new Error('Could not save your story to the cloud. Your local copy is safe; we will retry.');
    }
  }

  return updated;
}

export async function deleteUserProject(userId: string, projectId: string): Promise<void> {
  const map = memoryProjectsByUser.get(userId);
  if (map) {
    map.delete(projectId);
  }

  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const encodedUser = encodeURIComponent(userId);
      const encodedProj = encodeURIComponent(projectId);
      await supabaseFetch(
        cfg,
        `stori_projects?id=eq.${encodedProj}&user_id=eq.${encodedUser}`,
        { method: 'DELETE' }
      );
    } catch {
      // Ignore upstream errors after local removal.
    }
  }
}

/** Owner dashboard in local development (no database). */
export function localMarketingData() {
  return { subscribers: memorySubscribers.size, inquiries: memoryInquiries.slice(0, 20) };
}

export async function saveNewsletterSubscriber(email: string): Promise<{ alreadySubscribed: boolean }> {
  const cleanEmail = email.trim().toLowerCase();
  const alreadySubscribed = memorySubscribers.has(cleanEmail);
  memorySubscribers.add(cleanEmail);

  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      await supabaseFetch(cfg, 'stori_subscribers?on_conflict=email', {
        method: 'POST',
        headers: { Prefer: 'resolution=ignore-duplicates' },
        body: JSON.stringify({
          id: `sub_${crypto.randomUUID().slice(0, 10)}`,
          email: cleanEmail,
          created_at: new Date().toISOString(),
        }),
      });
    } catch {
      // Local memory mirror already recorded subscriber.
    }
  }

  return { alreadySubscribed };
}

export async function saveStudioInquiry(params: {
  name: string;
  email: string;
  projectType: string;
  message: string;
}): Promise<StudioInquiry> {
  const inquiry: StudioInquiry = {
    id: `INQ-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    name: params.name.trim().slice(0, 80),
    email: params.email.trim().toLowerCase().slice(0, 120),
    projectType: params.projectType.trim().slice(0, 60),
    message: params.message.trim().slice(0, 1500),
    createdAt: new Date().toISOString(),
  };

  memoryInquiries.unshift(inquiry);
  if (memoryInquiries.length > 100) {
    memoryInquiries.pop();
  }

  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      await supabaseFetch(cfg, 'stori_inquiries', {
        method: 'POST',
        body: JSON.stringify({
          id: inquiry.id,
          name: inquiry.name,
          email: inquiry.email,
          project_type: inquiry.projectType,
          message: inquiry.message,
          created_at: inquiry.createdAt,
        }),
      });
    } catch {
      // Local store already recorded inquiry.
    }
  }

  return inquiry;
}
