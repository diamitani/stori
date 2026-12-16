import type { StoryProject } from '../src/types/stori.ts';

interface SupabaseConfig {
  url: string;
  serviceRoleKey: string;
}

const memoryProjectsByUser = new Map<string, Map<string, StoryProject>>();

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
      await supabaseFetch(cfg, 'stori_projects?on_conflict=id', {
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
    } catch {
      // Keep local mirror intact even if external Supabase sync fails transiently.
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
