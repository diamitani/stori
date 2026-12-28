/**
 * Workspace storage: project files, version history, saved documents and the activity log.
 *
 * With Supabase configured, everything lives in Postgres + the private `stori-workspace`
 * Storage bucket (see supabase/migrations/20261217000000_stori_workspace.sql).
 * Without it (local development), the same API works from memory so the app never breaks,
 * but nothing survives a restart.
 *
 * File uploads go straight from the browser to Storage with a short-lived signed URL, so
 * large files never pass through (or time out) the API function. The server only signs the
 * request beforehand and checks the real size afterwards.
 */
import { PLANS } from '../../src/lib/plans.ts';
import crypto from 'crypto';
import type {
  ActivityEntry,
  AssetKind,
  DocumentKind,
  PlanTier,
  ProjectVersionSummary,
  StorageSnapshot,
  StoryProject,
  VersionSource,
  WorkspaceAsset,
  WorkspaceDocument,
} from '../../src/types/stori.ts';
import { getSupabaseAdmin, isSupabaseAuthConfigured } from '../supabase/client.ts';

export const BUCKET = 'stori-workspace';
const MB = 1024 * 1024;
export const MAX_FILE_BYTES = 50 * MB;
const LOCAL_MAX_FILE_BYTES = 15 * MB;
export const STORAGE_LIMIT_BYTES: Record<PlanTier, number> = {
  free: PLANS.free.storageBytes,
  pro: PLANS.pro.storageBytes,
  studio: PLANS.studio.storageBytes,
};
const MAX_VERSIONS_PER_PROJECT = 60;
const AUTOSAVE_EVERY_MS = 30 * 60 * 1000;
const TICKET_TTL_MS = 15 * 60 * 1000;

export const ASSET_KINDS: AssetKind[] = [
  'manuscript', 'screenplay', 'reference', 'research', 'contract', 'image', 'audio', 'video', 'export', 'other',
];
export const DOCUMENT_KINDS: DocumentKind[] = ['template', 'agent', 'pitch', 'legal', 'note', 'other'];

/** Same list as the bucket's allowed_mime_types in the migration. */
const ALLOWED_MIME = new Set([
  'text/plain', 'text/markdown', 'text/csv', 'application/json', 'application/octet-stream',
  'application/pdf', 'application/rtf', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel', 'application/zip',
  'image/png', 'image/jpeg', 'image/webp', 'image/gif',
  'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/x-m4a',
  'video/mp4', 'video/quicktime',
]);

/** Writers' formats browsers often label oddly (or not at all). */
const MIME_BY_EXT: Record<string, string> = {
  md: 'text/markdown', markdown: 'text/markdown', txt: 'text/plain', fountain: 'text/plain', spmd: 'text/plain',
  fdx: 'application/octet-stream', highland: 'application/octet-stream', scriv: 'application/zip',
  csv: 'text/csv', json: 'application/json', pdf: 'application/pdf', rtf: 'application/rtf',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls: 'application/vnd.ms-excel',
  zip: 'application/zip', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
  mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/x-m4a', mp4: 'video/mp4', mov: 'video/quicktime',
};

const TEXT_EXTENSIONS = new Set(['md', 'markdown', 'txt', 'fountain', 'spmd', 'csv', 'json', 'fdx']);

export class WorkspaceError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

// ------------------------------------------------------------------ memory fallback

interface MemoryAsset extends WorkspaceAsset {
  userId: string;
  storagePath: string;
}
interface MemoryVersion extends ProjectVersionSummary {
  userId: string;
  payload: StoryProject;
}
interface MemoryDocument extends WorkspaceDocument {
  userId: string;
}
const mem = {
  assets: new Map<string, MemoryAsset>(),
  files: new Map<string, Buffer>(),
  versions: [] as MemoryVersion[],
  documents: new Map<string, MemoryDocument>(),
  activity: [] as (ActivityEntry & { userId: string })[],
};

/** Supabase only when its auth is on too: rows are keyed by Supabase user ids. */
function db() {
  return isSupabaseAuthConfigured() ? getSupabaseAdmin() : null;
}

export function workspaceMode(): 'supabase' | 'local' {
  return db() ? 'supabase' : 'local';
}

// ------------------------------------------------------------------ helpers

function extOf(fileName: string): string {
  const m = fileName.toLowerCase().match(/\.([a-z0-9]{1,10})$/);
  return m ? m[1] : '';
}

export function safeFileName(name: string): string {
  const base = String(name || '').split(/[\\/]/).pop() || 'file';
  const cleaned = base.normalize('NFKD').replace(/[^\w.\- ]+/g, '').replace(/\s+/g, '-').replace(/^\.+/, '');
  return (cleaned || 'file').slice(0, 120);
}

export function normalizeMime(fileName: string, mime: string): string {
  const m = String(mime || '').toLowerCase().split(';')[0].trim();
  if (m && ALLOWED_MIME.has(m) && m !== 'application/octet-stream') return m;
  return MIME_BY_EXT[extOf(fileName)] || (m && ALLOWED_MIME.has(m) ? m : '');
}

export function isTextAsset(asset: { fileName: string; mimeType: string }): boolean {
  return asset.mimeType.startsWith('text/') || asset.mimeType === 'application/json' || TEXT_EXTENSIONS.has(extOf(asset.fileName));
}

function ticketSecret(): string {
  return process.env.SESSION_SECRET?.trim() || localSecret;
}
const localSecret = crypto.randomBytes(32).toString('hex');

function signTicket(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', ticketSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

interface UploadTicket {
  u: string; // user id
  p: string; // project id
  path: string;
  name: string;
  mime: string;
  kind: AssetKind;
  exp: number;
}

export function readTicket(ticket: string): UploadTicket {
  const [body, sig] = String(ticket || '').split('.');
  if (!body || !sig) throw new WorkspaceError('Upload link is invalid.', 400);
  const expected = crypto.createHmac('sha256', ticketSecret()).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new WorkspaceError('Upload link is invalid.', 400);
  const t = JSON.parse(Buffer.from(body, 'base64url').toString()) as UploadTicket;
  if (Date.now() > t.exp) throw new WorkspaceError('Upload link expired. Please try again.', 410);
  return t;
}

export function cleanProjectId(id: string): string {
  const v = String(id || '').trim();
  if (!/^[A-Za-z0-9_\-]{1,120}$/.test(v)) throw new WorkspaceError('Invalid project id.', 400);
  return v;
}

function isUuid(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function fail(error: { message: string } | null, what: string): void {
  if (error) {
    console.error(`[workspace] ${what}:`, error.message);
    throw new WorkspaceError(`Could not ${what}. Please try again.`, 502);
  }
}

// ------------------------------------------------------------------ activity

export async function logActivity(userId: string, projectId: string | null, action: string, detail: Record<string, unknown> = {}) {
  const client = db();
  if (client) {
    const { error } = await client.from('stori_activity').insert({ user_id: userId, project_id: projectId, action, detail });
    if (error) console.error('[workspace] activity log:', error.message);
    return;
  }
  mem.activity.unshift({ id: crypto.randomUUID(), userId, projectId, action, detail, createdAt: new Date().toISOString() });
  if (mem.activity.length > 2000) mem.activity.length = 2000;
}

export async function listActivity(userId: string, projectId: string, limit = 30): Promise<ActivityEntry[]> {
  const client = db();
  if (client) {
    const { data, error } = await client
      .from('stori_activity')
      .select('id, project_id, action, detail, created_at')
      .eq('user_id', userId)
      .eq('project_id', projectId)
      .order('created_at', { ascending: false })
      .limit(limit);
    fail(error, 'load activity');
    return (data || []).map((r) => ({
      id: String(r.id),
      projectId: r.project_id,
      action: r.action,
      detail: r.detail || {},
      createdAt: r.created_at,
    }));
  }
  return mem.activity
    .filter((a) => a.userId === userId && a.projectId === projectId)
    .slice(0, limit)
    .map(({ userId: _u, ...a }) => a);
}

// ------------------------------------------------------------------ files

export async function storageSnapshot(userId: string, plan: PlanTier): Promise<StorageSnapshot> {
  const client = db();
  let used = 0;
  if (client) {
    const { data, error } = await client.rpc('stori_storage_used', { p_user_id: userId });
    fail(error, 'check storage');
    used = Number(data || 0);
  } else {
    for (const a of mem.assets.values()) if (a.userId === userId) used += a.sizeBytes;
  }
  return {
    usedBytes: used,
    limitBytes: STORAGE_LIMIT_BYTES[plan] ?? STORAGE_LIMIT_BYTES.free,
    maxFileBytes: client ? MAX_FILE_BYTES : LOCAL_MAX_FILE_BYTES,
  };
}

function mapAsset(r: Record<string, any>): WorkspaceAsset {
  return {
    id: r.id,
    projectId: r.project_id,
    kind: r.kind,
    fileName: r.file_name,
    mimeType: r.mime_type,
    sizeBytes: Number(r.size_bytes),
    notes: r.notes || '',
    createdAt: r.created_at,
  };
}

export async function createUploadTicket(params: {
  userId: string;
  plan: PlanTier;
  projectId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  kind: AssetKind;
}): Promise<{ ticket: string; uploadUrl: string; headers: Record<string, string>; maxBytes: number }> {
  const projectId = cleanProjectId(params.projectId);
  const fileName = safeFileName(params.fileName);
  const mime = normalizeMime(fileName, params.mimeType);
  if (!mime) throw new WorkspaceError('That file type is not supported. Try PDF, Word, Markdown, Fountain, text, images or audio.');
  const size = Number(params.sizeBytes);
  if (!Number.isFinite(size) || size <= 0) throw new WorkspaceError('That file looks empty.');
  const storage = await storageSnapshot(params.userId, params.plan);
  if (size > storage.maxFileBytes) {
    throw new WorkspaceError(`Files can be up to ${Math.round(storage.maxFileBytes / MB)} MB.`, 413);
  }
  if (storage.usedBytes + size > storage.limitBytes) {
    throw new WorkspaceError('You are out of storage on your plan. Delete files or upgrade for more space.', 413);
  }
  const kind = ASSET_KINDS.includes(params.kind) ? params.kind : 'other';
  const path = `${params.userId}/${projectId}/${crypto.randomUUID()}-${fileName}`;
  const ticket = signTicket({ u: params.userId, p: projectId, path, name: fileName, mime, kind, exp: Date.now() + TICKET_TTL_MS });

  const client = db();
  if (client) {
    const { data, error } = await client.storage.from(BUCKET).createSignedUploadUrl(path);
    fail(error, 'prepare the upload');
    return {
      ticket,
      uploadUrl: data!.signedUrl,
      headers: { 'content-type': mime, 'x-upsert': 'false' },
      maxBytes: storage.maxFileBytes,
    };
  }
  return {
    ticket,
    uploadUrl: `/api/workspace/local-upload?ticket=${encodeURIComponent(ticket)}`,
    headers: { 'content-type': mime },
    maxBytes: storage.maxFileBytes,
  };
}

/** Local mode only: receives the file bytes the browser PUTs. */
export function storeLocalUpload(ticketValue: string, body: Buffer) {
  const t = readTicket(ticketValue);
  if (body.length > LOCAL_MAX_FILE_BYTES) throw new WorkspaceError('File is too large.', 413);
  mem.files.set(t.path, body);
}

export async function completeUpload(params: {
  userId: string;
  plan: PlanTier;
  ticket: string;
  notes?: string;
}): Promise<WorkspaceAsset> {
  const t = readTicket(params.ticket);
  if (t.u !== params.userId) throw new WorkspaceError('Upload link is invalid.', 403);
  const notes = String(params.notes || '').slice(0, 2000);
  const client = db();

  if (client) {
    const { data: info, error: infoErr } = await client.storage.from(BUCKET).info(t.path);
    if (infoErr || !info) throw new WorkspaceError('We could not find the uploaded file. Please upload it again.', 409);
    const size = Number(info.size ?? 0);
    const storage = await storageSnapshot(params.userId, params.plan);
    if (size > MAX_FILE_BYTES || storage.usedBytes + size > storage.limitBytes) {
      await client.storage.from(BUCKET).remove([t.path]);
      throw new WorkspaceError('That upload would go over your storage limit.', 413);
    }
    const { data, error } = await client
      .from('stori_assets')
      .insert({
        user_id: params.userId,
        project_id: t.p,
        kind: t.kind,
        file_name: t.name,
        storage_path: t.path,
        mime_type: t.mime,
        size_bytes: size,
        notes,
      })
      .select('*')
      .single();
    fail(error, 'save the file');
    const asset = mapAsset(data!);
    await logActivity(params.userId, t.p, 'file.uploaded', { fileName: asset.fileName, kind: asset.kind, sizeBytes: size });
    return asset;
  }

  const bytes = mem.files.get(t.path);
  if (!bytes) throw new WorkspaceError('We could not find the uploaded file. Please upload it again.', 409);
  const asset: MemoryAsset = {
    id: crypto.randomUUID(),
    userId: params.userId,
    projectId: t.p,
    kind: t.kind,
    fileName: t.name,
    mimeType: t.mime,
    sizeBytes: bytes.length,
    notes,
    createdAt: new Date().toISOString(),
    storagePath: t.path,
  };
  mem.assets.set(asset.id, asset);
  await logActivity(params.userId, t.p, 'file.uploaded', { fileName: asset.fileName, kind: asset.kind, sizeBytes: asset.sizeBytes });
  const { userId: _u, storagePath: _s, ...pub } = asset;
  return pub;
}

export async function listAssets(userId: string, projectId: string): Promise<WorkspaceAsset[]> {
  const pid = cleanProjectId(projectId);
  const client = db();
  if (client) {
    const { data, error } = await client
      .from('stori_assets')
      .select('*')
      .eq('user_id', userId)
      .eq('project_id', pid)
      .order('created_at', { ascending: false });
    fail(error, 'load files');
    return (data || []).map(mapAsset);
  }
  return [...mem.assets.values()]
    .filter((a) => a.userId === userId && a.projectId === pid)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ userId: _u, storagePath: _s, ...a }) => a);
}

async function findAsset(userId: string, assetId: string): Promise<WorkspaceAsset & { storagePath: string }> {
  if (!isUuid(assetId)) throw new WorkspaceError('File not found.', 404);
  const client = db();
  if (client) {
    const { data, error } = await client.from('stori_assets').select('*').eq('id', assetId).eq('user_id', userId).maybeSingle();
    fail(error, 'load the file');
    if (!data) throw new WorkspaceError('File not found.', 404);
    return { ...mapAsset(data), storagePath: data.storage_path };
  }
  const a = mem.assets.get(assetId);
  if (!a || a.userId !== userId) throw new WorkspaceError('File not found.', 404);
  return a;
}

/** A short-lived link the browser can open to download a file. */
export async function assetDownloadUrl(userId: string, assetId: string): Promise<string> {
  const asset = await findAsset(userId, assetId);
  const client = db();
  if (client) {
    const { data, error } = await client.storage.from(BUCKET).createSignedUrl(asset.storagePath, 120, { download: asset.fileName });
    fail(error, 'prepare the download');
    return data!.signedUrl;
  }
  const ticket = signTicket({ u: userId, p: asset.projectId, path: asset.storagePath, name: asset.fileName, mime: asset.mimeType, kind: asset.kind, exp: Date.now() + 120000 });
  return `/api/workspace/local-download?ticket=${encodeURIComponent(ticket)}`;
}

/** Local mode only: serves a file for a download ticket. */
export function readLocalDownload(ticketValue: string): { buffer: Buffer; mimeType: string; fileName: string } {
  const t = readTicket(ticketValue);
  const buffer = mem.files.get(t.path);
  if (!buffer) throw new WorkspaceError('File not found.', 404);
  return { buffer, mimeType: t.mime, fileName: t.name };
}

/** Text content of an uploaded file (for Showrunner). */
export async function readAssetText(
  userId: string,
  projectId: string,
  ref: string,
  maxChars = 40000
): Promise<{ asset: WorkspaceAsset; text: string; truncated: boolean }> {
  const assets = await listAssets(userId, projectId);
  const needle = String(ref || '').toLowerCase();
  const asset = assets.find((a) => a.id === ref) || assets.find((a) => a.fileName.toLowerCase().includes(needle));
  if (!asset) throw new WorkspaceError(`No file matching "${ref}" in this project.`, 404);
  if (!isTextAsset(asset)) {
    throw new WorkspaceError(`${asset.fileName} is not a text file. Showrunner can read .md, .txt, .fountain, .fdx, .csv and .json files.`, 415);
  }
  const full = await findAsset(userId, asset.id);
  let buffer: Buffer;
  const client = db();
  if (client) {
    const { data, error } = await client.storage.from(BUCKET).download(full.storagePath);
    fail(error, 'read the file');
    buffer = Buffer.from(await data!.arrayBuffer());
  } else {
    buffer = mem.files.get(full.storagePath) || Buffer.alloc(0);
  }
  const text = buffer.toString('utf8');
  return { asset, text: text.slice(0, maxChars), truncated: text.length > maxChars };
}

export async function deleteAsset(userId: string, assetId: string): Promise<void> {
  const asset = await findAsset(userId, assetId);
  const client = db();
  if (client) {
    const { error: rmErr } = await client.storage.from(BUCKET).remove([asset.storagePath]);
    fail(rmErr, 'delete the file');
    const { error } = await client.from('stori_assets').delete().eq('id', asset.id).eq('user_id', userId);
    fail(error, 'delete the file');
  } else {
    mem.files.delete(asset.storagePath);
    mem.assets.delete(asset.id);
  }
  await logActivity(userId, asset.projectId, 'file.deleted', { fileName: asset.fileName });
}

// ------------------------------------------------------------------ versions

export function projectWordCount(p: StoryProject): number {
  const count = (s: string) => (s || '').trim().split(/\s+/).filter(Boolean).length;
  let n = 0;
  for (const c of p.chapters || []) n += count(c.content);
  for (const s of p.scenes || []) for (const b of s.blocks || []) n += count(b.text);
  return n;
}

function mapVersion(r: Record<string, any>): ProjectVersionSummary {
  return {
    id: r.id,
    projectId: r.project_id,
    label: r.label || '',
    source: r.source,
    wordCount: r.word_count || 0,
    createdAt: r.created_at,
  };
}

export async function listVersions(userId: string, projectId: string): Promise<ProjectVersionSummary[]> {
  const pid = cleanProjectId(projectId);
  const client = db();
  if (client) {
    const { data, error } = await client
      .from('stori_project_versions')
      .select('id, project_id, label, source, word_count, created_at')
      .eq('user_id', userId)
      .eq('project_id', pid)
      .order('created_at', { ascending: false })
      .limit(MAX_VERSIONS_PER_PROJECT);
    fail(error, 'load version history');
    return (data || []).map(mapVersion);
  }
  return mem.versions
    .filter((v) => v.userId === userId && v.projectId === pid)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ userId: _u, payload: _p, ...v }) => v);
}

export async function createVersion(params: {
  userId: string;
  project: StoryProject;
  source: VersionSource;
  label?: string;
}): Promise<ProjectVersionSummary> {
  const pid = cleanProjectId(params.project.id);
  const label = String(params.label || '').trim().slice(0, 140);
  const wordCount = projectWordCount(params.project);
  const client = db();
  let version: ProjectVersionSummary;
  if (client) {
    const { data, error } = await client
      .from('stori_project_versions')
      .insert({ user_id: params.userId, project_id: pid, label, source: params.source, word_count: wordCount, payload: params.project })
      .select('id, project_id, label, source, word_count, created_at')
      .single();
    fail(error, 'save a version');
    version = mapVersion(data!);
    // Keep the newest versions only.
    const { data: old } = await client
      .from('stori_project_versions')
      .select('id')
      .eq('user_id', params.userId)
      .eq('project_id', pid)
      .order('created_at', { ascending: false })
      .range(MAX_VERSIONS_PER_PROJECT, MAX_VERSIONS_PER_PROJECT + 50);
    if (old?.length) await client.from('stori_project_versions').delete().in('id', old.map((r) => r.id));
  } else {
    const v: MemoryVersion = {
      id: crypto.randomUUID(),
      userId: params.userId,
      projectId: pid,
      label,
      source: params.source,
      wordCount,
      createdAt: new Date().toISOString(),
      payload: structuredClone(params.project),
    };
    mem.versions.push(v);
    const mine = mem.versions.filter((x) => x.userId === params.userId && x.projectId === pid);
    if (mine.length > MAX_VERSIONS_PER_PROJECT) {
      const drop = new Set(mine.slice(0, mine.length - MAX_VERSIONS_PER_PROJECT).map((x) => x.id));
      mem.versions = mem.versions.filter((x) => !drop.has(x.id));
    }
    const { userId: _u, payload: _p, ...pub } = v;
    version = pub;
  }
  if (params.source !== 'autosave') {
    await logActivity(params.userId, pid, 'version.saved', { label, source: params.source, wordCount });
  }
  return version;
}

/** Called on every project save: snapshots at most every 30 minutes. */
export async function maybeAutosave(userId: string, project: StoryProject): Promise<void> {
  try {
    const latest = (await listVersions(userId, project.id))[0];
    if (latest && Date.now() - new Date(latest.createdAt).getTime() < AUTOSAVE_EVERY_MS) return;
    await createVersion({ userId, project, source: 'autosave', label: 'Autosave' });
  } catch (err) {
    console.error('[workspace] autosave skipped:', err instanceof Error ? err.message : err);
  }
}

export async function getVersionPayload(userId: string, versionId: string): Promise<{ version: ProjectVersionSummary; project: StoryProject }> {
  if (!isUuid(versionId)) throw new WorkspaceError('Version not found.', 404);
  const client = db();
  if (client) {
    const { data, error } = await client
      .from('stori_project_versions')
      .select('*')
      .eq('id', versionId)
      .eq('user_id', userId)
      .maybeSingle();
    fail(error, 'load that version');
    if (!data) throw new WorkspaceError('Version not found.', 404);
    return { version: mapVersion(data), project: data.payload as StoryProject };
  }
  const v = mem.versions.find((x) => x.id === versionId && x.userId === userId);
  if (!v) throw new WorkspaceError('Version not found.', 404);
  const { userId: _u, payload, ...pub } = v;
  return { version: pub, project: structuredClone(payload) };
}

// ------------------------------------------------------------------ documents

function mapDoc(r: Record<string, any>): WorkspaceDocument {
  return {
    id: r.id,
    projectId: r.project_id,
    title: r.title,
    kind: r.kind,
    templateSlug: r.template_slug || null,
    body: r.body || '',
    status: r.status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function cleanDocInput(input: Partial<WorkspaceDocument>) {
  const out: Record<string, unknown> = {};
  if (input.title !== undefined) {
    const t = String(input.title).trim().slice(0, 200);
    if (!t) throw new WorkspaceError('Give the document a title.');
    out.title = t;
  }
  if (input.body !== undefined) {
    const b = String(input.body);
    if (b.length > 200000) throw new WorkspaceError('Documents can be up to 200,000 characters.', 413);
    out.body = b;
  }
  if (input.kind !== undefined) out.kind = DOCUMENT_KINDS.includes(input.kind) ? input.kind : 'other';
  if (input.status !== undefined) out.status = input.status === 'final' ? 'final' : 'draft';
  if (input.templateSlug !== undefined) {
    const s = input.templateSlug ? String(input.templateSlug) : null;
    out.template_slug = s && /^[a-z0-9-]{1,100}$/.test(s) ? s : null;
  }
  return out;
}

export async function listDocuments(userId: string, projectId: string): Promise<WorkspaceDocument[]> {
  const pid = cleanProjectId(projectId);
  const client = db();
  if (client) {
    const { data, error } = await client
      .from('stori_documents')
      .select('*')
      .eq('user_id', userId)
      .eq('project_id', pid)
      .order('updated_at', { ascending: false });
    fail(error, 'load documents');
    return (data || []).map(mapDoc);
  }
  return [...mem.documents.values()]
    .filter((d) => d.userId === userId && d.projectId === pid)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map(({ userId: _u, ...d }) => d);
}

export async function createDocument(userId: string, projectId: string, input: Partial<WorkspaceDocument>): Promise<WorkspaceDocument> {
  const pid = cleanProjectId(projectId);
  const fields = cleanDocInput({ kind: 'note', status: 'draft', body: '', ...input, title: input.title ?? '' });
  const client = db();
  let doc: WorkspaceDocument;
  if (client) {
    const { data, error } = await client
      .from('stori_documents')
      .insert({ user_id: userId, project_id: pid, ...fields })
      .select('*')
      .single();
    fail(error, 'save the document');
    doc = mapDoc(data!);
  } else {
    const now = new Date().toISOString();
    const d: MemoryDocument = {
      id: crypto.randomUUID(),
      userId,
      projectId: pid,
      title: fields.title as string,
      kind: fields.kind as DocumentKind,
      templateSlug: (fields.template_slug as string) || null,
      body: fields.body as string,
      status: fields.status as 'draft' | 'final',
      createdAt: now,
      updatedAt: now,
    };
    mem.documents.set(d.id, d);
    const { userId: _u, ...pub } = d;
    doc = pub;
  }
  await logActivity(userId, pid, 'document.created', { title: doc.title, kind: doc.kind });
  return doc;
}

export async function updateDocument(userId: string, docId: string, input: Partial<WorkspaceDocument>): Promise<WorkspaceDocument> {
  if (!isUuid(docId)) throw new WorkspaceError('Document not found.', 404);
  const fields = cleanDocInput(input);
  const client = db();
  if (client) {
    const { data, error } = await client
      .from('stori_documents')
      .update(fields)
      .eq('id', docId)
      .eq('user_id', userId)
      .select('*')
      .maybeSingle();
    fail(error, 'update the document');
    if (!data) throw new WorkspaceError('Document not found.', 404);
    return mapDoc(data);
  }
  const d = mem.documents.get(docId);
  if (!d || d.userId !== userId) throw new WorkspaceError('Document not found.', 404);
  if (fields.title !== undefined) d.title = fields.title as string;
  if (fields.body !== undefined) d.body = fields.body as string;
  if (fields.kind !== undefined) d.kind = fields.kind as DocumentKind;
  if (fields.status !== undefined) d.status = fields.status as 'draft' | 'final';
  if (fields.template_slug !== undefined) d.templateSlug = fields.template_slug as string | null;
  d.updatedAt = new Date().toISOString();
  const { userId: _u, ...pub } = d;
  return pub;
}

export async function deleteDocument(userId: string, docId: string): Promise<void> {
  if (!isUuid(docId)) throw new WorkspaceError('Document not found.', 404);
  const client = db();
  if (client) {
    const { data, error } = await client
      .from('stori_documents')
      .delete()
      .eq('id', docId)
      .eq('user_id', userId)
      .select('project_id, title')
      .maybeSingle();
    fail(error, 'delete the document');
    if (data) await logActivity(userId, data.project_id, 'document.deleted', { title: data.title });
    return;
  }
  const d = mem.documents.get(docId);
  if (d && d.userId === userId) {
    mem.documents.delete(docId);
    await logActivity(userId, d.projectId, 'document.deleted', { title: d.title });
  }
}

// ------------------------------------------------------------------ project cleanup

/**
 * Account deletion: clears every project's files (including projects that were never synced,
 * so no uploads are left behind) and the Showrunner chat history.
 */
export async function purgeUserData(userId: string): Promise<void> {
  const ids = new Set<string>();
  const client = db();
  if (client) {
    for (const table of ['stori_assets', 'stori_project_versions', 'stori_documents']) {
      const { data, error } = await client.from(table).select('project_id').eq('user_id', userId).limit(10000);
      if (error) throw new WorkspaceError('Could not delete your files. Please try again.', 502);
      for (const row of data || []) ids.add(row.project_id);
    }
  } else {
    for (const a of mem.assets.values()) if (a.userId === userId) ids.add(a.projectId);
    for (const v of mem.versions) if (v.userId === userId) ids.add(v.projectId);
    for (const d of mem.documents.values()) if (d.userId === userId) ids.add(d.projectId);
  }
  for (const id of ids) await deleteProjectWorkspace(userId, id);
  if (client) {
    const { error } = await client.from('stori_agent_runs').delete().eq('user_id', userId);
    if (error) throw new WorkspaceError('Could not delete your chat history. Please try again.', 502);
  }
}

/** Removes every file, version and document for a deleted project. */
export async function deleteProjectWorkspace(userId: string, projectId: string): Promise<void> {
  const pid = cleanProjectId(projectId);
  const client = db();
  if (client) {
    const { data: assets } = await client.from('stori_assets').select('storage_path').eq('user_id', userId).eq('project_id', pid);
    const paths = (assets || []).map((a) => a.storage_path);
    for (let i = 0; i < paths.length; i += 100) await client.storage.from(BUCKET).remove(paths.slice(i, i + 100));
    await Promise.all([
      client.from('stori_assets').delete().eq('user_id', userId).eq('project_id', pid),
      client.from('stori_project_versions').delete().eq('user_id', userId).eq('project_id', pid),
      client.from('stori_documents').delete().eq('user_id', userId).eq('project_id', pid),
    ]);
  } else {
    for (const [id, a] of mem.assets) {
      if (a.userId === userId && a.projectId === pid) {
        mem.files.delete(a.storagePath);
        mem.assets.delete(id);
      }
    }
    mem.versions = mem.versions.filter((v) => !(v.userId === userId && v.projectId === pid));
    for (const [id, d] of mem.documents) if (d.userId === userId && d.projectId === pid) mem.documents.delete(id);
  }
  await logActivity(userId, pid, 'project.deleted', {});
}
