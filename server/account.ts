/**
 * The writer's own data (export, delete) and the owner's business numbers.
 */
import type { UserAccount } from '../src/types/stori.ts';
import { PLANS } from '../src/lib/plans.ts';
import { deleteAccountRecord, listLocalUsers } from './auth.ts';
import { cancelAllSubscriptions } from './billing/stripe.ts';
import { getSupabaseAdmin, isSupabaseAuthConfigured } from './supabase/client.ts';
import { deleteUserProject, listUserProjects, localMarketingData } from './supabase.ts';
import { purgeUserData, listActivity, listAssets, listDocuments, listVersions } from './workspace/store.ts';

const db = () => (isSupabaseAuthConfigured() ? getSupabaseAdmin() : null);

export async function exportAccount(user: UserAccount) {
  const projects = await listUserProjects(user.id);
  return {
    exportedAt: new Date().toISOString(),
    account: { name: user.name, email: user.email, role: user.role, plan: user.plan, createdAt: user.createdAt },
    projects: await Promise.all(
      projects.map(async (project) => ({
        project,
        documents: await listDocuments(user.id, project.id),
        files: await listAssets(user.id, project.id), // download the files themselves from the Workspace tab
        versions: await listVersions(user.id, project.id),
        activity: await listActivity(user.id, project.id, 100),
      }))
    ),
  };
}

export async function deleteAccount(user: UserAccount): Promise<void> {
  await cancelAllSubscriptions(user.id); // first: if this fails we must not lose the billing link
  for (const project of await listUserProjects(user.id)) {
    await deleteUserProject(user.id, project.id);
  }
  await purgeUserData(user.id);
  await deleteAccountRecord(user.id); // the database removes remaining rows (on delete cascade)
}

export async function adminOverview() {
  const client = db();
  const dayStart = new Date(new Date().toISOString().slice(0, 10)).toISOString();
  const since30 = new Date(Date.now() - 30 * 86_400_000).toISOString();
  let users: { name: string; email: string; plan: string; createdAt: string }[] = [];
  let usage: { units: number; input_tokens: number; output_tokens: number; created_at: string }[] = [];
  let inquiries: { name: string; email: string; projectType: string; message: string; createdAt: string }[] = [];
  let subscribers = 0;
  let alerts: { action: string; createdAt: string }[] = [];
  let truncated = false;

  if (client) {
    const [u, e, i, s, a] = await Promise.all([
      client.from('stori_profiles').select('name,email,plan,created_at').order('created_at', { ascending: false }).limit(1000),
      client.from('stori_usage_events').select('units,input_tokens,output_tokens,created_at').gte('created_at', since30).order('created_at', { ascending: false }).limit(1000),
      client.from('stori_inquiries').select('name,email,project_type,message,created_at').order('created_at', { ascending: false }).limit(20),
      client.from('stori_subscribers').select('id', { count: 'exact', head: true }),
      client.from('stori_activity').select('action,created_at').like('action', 'billing.%').order('created_at', { ascending: false }).limit(10),
    ]);
    const failed = [u, e, i, s, a].find((r) => r.error);
    if (failed) throw new Error(failed.error!.message);
    users = (u.data || []).map((r) => ({ name: r.name, email: r.email, plan: r.plan, createdAt: r.created_at }));
    usage = e.data || [];
    truncated = users.length === 1000 || usage.length === 1000;
    inquiries = (i.data || []).map((r) => ({ name: r.name, email: r.email, projectType: r.project_type, message: r.message, createdAt: r.created_at }));
    subscribers = s.count || 0;
    alerts = (a.data || []).map((r) => ({ action: r.action, createdAt: r.created_at }));
  } else {
    users = listLocalUsers().map((r) => ({ name: r.name, email: r.email, plan: r.plan || 'free', createdAt: r.createdAt }));
    const local = localMarketingData();
    inquiries = local.inquiries;
    subscribers = local.subscribers;
  }

  const byPlan = { free: 0, pro: 0, studio: 0 };
  for (const u of users) byPlan[u.plan as keyof typeof byPlan] = (byPlan[u.plan as keyof typeof byPlan] || 0) + 1;
  const sum = (rows: typeof usage) => ({
    actions: rows.reduce((n, r) => n + r.units, 0),
    tokens: rows.reduce((n, r) => n + r.input_tokens + r.output_tokens, 0),
  });
  return {
    users: { total: users.length, byPlan, recent: users.slice(0, 10) },
    estimatedMrr: byPlan.pro * PLANS.pro.priceMonthly + byPlan.studio * PLANS.studio.priceMonthly,
    ai: { today: sum(usage.filter((r) => r.created_at >= dayStart)), last30Days: sum(usage) },
    inquiries,
    subscribers,
    alerts,
    truncated,
  };
}
