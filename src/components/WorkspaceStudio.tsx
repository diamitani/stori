import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Circle,
  CircleDashed,
  Download,
  FileText,
  History,
  Loader2,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { storiApi } from '../lib/api';
import { downloadText, renderMarkdown } from '../lib/markdown';
import { evaluateWorkflow } from '../lib/workflow';
import type {
  ActivityEntry,
  AssetKind,
  ProjectVersionSummary,
  StorageSnapshot,
  StoryProject,
  WorkflowStatus,
  WorkspaceAsset,
  WorkspaceDocument,
} from '../types/stori';

interface WorkspaceStudioProps {
  project: StoryProject;
  authToken: string | null;
  isSignedIn: boolean;
  onChangeProject: (updater: (prev: StoryProject) => StoryProject) => void;
  onAskShowrunner: (prompt: string) => void;
  onOpenResource: (slug: string) => void;
  onRequireAccount: () => void;
  onNotify: (msg: string) => void;
}

const STATUS_LABEL: Record<WorkflowStatus, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  done: 'Done',
  skipped: 'Skipped',
};

const KIND_OPTIONS: { value: AssetKind; label: string }[] = [
  { value: 'manuscript', label: 'Manuscript' },
  { value: 'screenplay', label: 'Screenplay' },
  { value: 'research', label: 'Research' },
  { value: 'reference', label: 'Reference' },
  { value: 'contract', label: 'Contract' },
  { value: 'image', label: 'Image' },
  { value: 'audio', label: 'Audio' },
  { value: 'video', label: 'Video' },
  { value: 'export', label: 'Export' },
  { value: 'other', label: 'Other' },
];

const ACTIVITY_LABEL: Record<string, string> = {
  'file.uploaded': 'Uploaded',
  'file.deleted': 'Deleted file',
  'version.saved': 'Saved version',
  'version.restored': 'Restored version',
  'document.created': 'Saved document',
  'document.deleted': 'Deleted document',
  'draft.approved': 'Approved AI draft',
};

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`;
}

function when(iso: string) {
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function guessKind(file: File): AssetKind {
  const n = file.name.toLowerCase();
  if (/\.(fountain|fdx|highland)$/.test(n)) return 'screenplay';
  if (/\.(docx?|md|txt|rtf|scriv)$/.test(n)) return 'manuscript';
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('audio/')) return 'audio';
  if (file.type.startsWith('video/')) return 'video';
  if (n.endsWith('.pdf')) return 'reference';
  return 'other';
}

function Card({ title, icon, action, children }: { title: string; icon: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-[#E5E0D5] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E0D5] px-5 py-3.5">
        <h3 className="inline-flex items-center gap-2 text-sm font-semibold">
          {icon}
          {title}
        </h3>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function WorkspaceStudio({
  project,
  authToken,
  isSignedIn,
  onChangeProject,
  onAskShowrunner,
  onOpenResource,
  onRequireAccount,
  onNotify,
}: WorkspaceStudioProps) {
  const workflow = useMemo(() => evaluateWorkflow(project), [project]);

  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [storage, setStorage] = useState<StorageSnapshot | null>(null);
  const [assets, setAssets] = useState<WorkspaceAsset[]>([]);
  const [versions, setVersions] = useState<ProjectVersionSummary[]>([]);
  const [documents, setDocuments] = useState<WorkspaceDocument[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [uploading, setUploading] = useState<string | null>(null);
  const [uploadKind, setUploadKind] = useState<AssetKind | 'auto'>('auto');
  const [versionLabel, setVersionLabel] = useState('');
  const [openDoc, setOpenDoc] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    setLoadError(null);
    try {
      const ws = await storiApi.getWorkspace(project.id, authToken);
      setStorage(ws.storage);
      setAssets(ws.assets);
      setVersions(ws.versions);
      setDocuments(ws.documents);
      setActivity(ws.activity);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load your workspace.');
    } finally {
      setLoading(false);
    }
  }, [authToken, project.id]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // ---------------------------------------------------------------- workflow
  function setTaskStatus(key: string, status: WorkflowStatus | 'auto') {
    onChangeProject((prev) => {
      const next = { ...(prev.workflow || {}) };
      if (status === 'auto') delete next[key];
      else next[key] = { ...next[key], status, updatedAt: new Date().toISOString() };
      return { ...prev, workflow: next };
    });
  }

  // ---------------------------------------------------------------- files
  async function uploadFiles(files: FileList | File[]) {
    if (!authToken) return onRequireAccount();
    for (const file of Array.from(files)) {
      setUploading(file.name);
      try {
        const kind = uploadKind === 'auto' ? guessKind(file) : uploadKind;
        const { asset } = await storiApi.uploadAsset(project.id, file, kind, authToken);
        setAssets((prev) => [asset, ...prev]);
        onNotify(`Uploaded ${asset.fileName}.`);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : `Could not upload ${file.name}.`);
      }
    }
    setUploading(null);
    void refresh();
  }

  async function downloadAsset(a: WorkspaceAsset) {
    if (!authToken) return;
    try {
      const { url } = await storiApi.assetDownloadUrl(a.id, authToken);
      window.location.assign(url);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not download that file.');
    }
  }

  async function removeAsset(a: WorkspaceAsset) {
    if (!authToken || !window.confirm(`Delete ${a.fileName}? This cannot be undone.`)) return;
    try {
      await storiApi.deleteAsset(a.id, authToken);
      setAssets((prev) => prev.filter((x) => x.id !== a.id));
      onNotify(`Deleted ${a.fileName}.`);
      void refresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete that file.');
    }
  }

  // ---------------------------------------------------------------- versions
  async function saveVersion() {
    if (!authToken) return onRequireAccount();
    try {
      const { version } = await storiApi.saveVersion(project, authToken, versionLabel.trim() || 'Saved version');
      setVersions((prev) => [version, ...prev]);
      setVersionLabel('');
      onNotify('Version saved. You can restore it any time.');
      void refresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save a version.');
    }
  }

  async function restoreVersion(v: ProjectVersionSummary) {
    if (!authToken) return;
    if (!window.confirm(`Restore "${v.label || 'this version'}" from ${when(v.createdAt)}? Your current state is saved first, so you can undo this.`)) return;
    try {
      const { project: restored } = await storiApi.restoreVersion(v.id, project, authToken);
      onChangeProject(() => restored);
      onNotify('Version restored.');
      void refresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not restore that version.');
    }
  }

  // ---------------------------------------------------------------- documents
  async function toggleFinal(d: WorkspaceDocument) {
    if (!authToken) return;
    try {
      const { document } = await storiApi.updateDocument(d.id, { status: d.status === 'final' ? 'draft' : 'final' }, authToken);
      setDocuments((prev) => prev.map((x) => (x.id === d.id ? document : x)));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update that document.');
    }
  }

  async function removeDocument(d: WorkspaceDocument) {
    if (!authToken || !window.confirm(`Delete "${d.title}"?`)) return;
    try {
      await storiApi.deleteDocument(d.id, authToken);
      setDocuments((prev) => prev.filter((x) => x.id !== d.id));
      void refresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete that document.');
    }
  }

  const storagePct = storage ? Math.min(100, Math.round((storage.usedBytes / storage.limitBytes) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* Progress header */}
      <section className="rounded-xl border border-[#E5E0D5] bg-white p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#1E3A5F]">Guided workflow · {workflow.format.replace('-', ' ')}</p>
            <h2 className="mt-1 font-editorial text-2xl font-semibold">{project.title}</h2>
            <p className="mt-1 text-sm text-[#5C5852]">
              {workflow.done} of {workflow.total} steps done · current stage: <strong>{workflow.currentStage}</strong>
            </p>
          </div>
          {workflow.next && (
            <div className="max-w-md rounded-lg bg-[#F2EFE9] px-4 py-3">
              <p className="text-[11px] font-semibold tracking-wide text-[#5C5852] uppercase">Next step</p>
              <p className="mt-0.5 text-sm font-medium">{workflow.next.title}</p>
              <button
                type="button"
                onClick={() => onAskShowrunner(workflow.next!.prompt)}
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#1E3A5F] hover:underline"
              >
                <Sparkles className="h-3.5 w-3.5" /> Do it with Showrunner
              </button>
            </div>
          )}
        </div>
        <div className="mt-5 h-2 overflow-hidden rounded-full bg-[#F2EFE9]" aria-label={`${workflow.percent}% complete`}>
          <div className="h-full rounded-full bg-[#1E3A5F] transition-all" style={{ width: `${workflow.percent}%` }} />
        </div>
      </section>

      {/* Workflow stages */}
      <div className="grid gap-4 xl:grid-cols-2">
        {workflow.stages.map((stage) => (
          <Card
            key={stage.key}
            title={stage.title}
            icon={stage.done === stage.total ? <CheckCircle2 className="h-4 w-4 text-[#2F5D2A]" /> : <CircleDashed className="h-4 w-4 text-[#1E3A5F]" />}
            action={<span className="text-xs text-[#5C5852]">{stage.done}/{stage.total}</span>}
          >
            <ul className="space-y-4">
              {stage.tasks.map((t) => (
                <li key={t.key} className="flex gap-3">
                  {t.status === 'done' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2F5D2A]" />
                  ) : t.status === 'skipped' ? (
                    <Circle className="mt-0.5 h-4 w-4 shrink-0 text-[#C9C2B6]" />
                  ) : t.status === 'in_progress' ? (
                    <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-[#B7791F]" />
                  ) : (
                    <Circle className="mt-0.5 h-4 w-4 shrink-0 text-[#9A9389]" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className={`text-sm font-medium ${t.status === 'skipped' ? 'text-[#9A9389] line-through' : ''}`}>{t.title}</p>
                      <select
                        value={t.source === 'manual' ? t.status : 'auto'}
                        onChange={(e) => setTaskStatus(t.key, e.target.value as WorkflowStatus | 'auto')}
                        aria-label={`Status for ${t.title}`}
                        className="rounded-md border border-[#E5E0D5] bg-white px-2 py-1 text-xs"
                      >
                        <option value="auto">
                          {t.autoDetectable ? `Automatic (${STATUS_LABEL[t.source === 'auto' ? 'done' : 'todo']})` : 'Not started'}
                        </option>
                        <option value="in_progress">In progress</option>
                        <option value="done">Done</option>
                        <option value="skipped">Skip</option>
                      </select>
                    </div>
                    <p className="mt-0.5 text-xs text-[#5C5852]">{t.why}</p>
                    <p className="mt-1 text-xs text-[#5C5852]">
                      <span className="font-medium text-[#181715]">Done when:</span> {t.doneWhen}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {t.guides.map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => onOpenResource(g)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#E5E0D5] px-2.5 py-0.5 text-[11px] text-[#1E3A5F] hover:bg-[#F2EFE9]"
                        >
                          <BookOpen className="h-3 w-3" /> {g.replace(/-/g, ' ')}
                        </button>
                      ))}
                      {t.status !== 'done' && t.status !== 'skipped' && (
                        <button
                          type="button"
                          onClick={() => onAskShowrunner(t.prompt)}
                          className="inline-flex items-center gap-1 rounded-full bg-[#1E3A5F] px-2.5 py-0.5 text-[11px] text-white hover:bg-[#162C49]"
                        >
                          <Sparkles className="h-3 w-3" /> Ask Showrunner
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>

      {!isSignedIn ? (
        <section className="rounded-xl border border-dashed border-[#D8D1C4] bg-white p-8 text-center">
          <h3 className="font-editorial text-xl font-semibold">Keep files, versions and documents with your story</h3>
          <p className="mx-auto mt-2 max-w-lg text-sm text-[#5C5852]">
            A free account adds private cloud storage for manuscripts, scripts, contracts and research, full version history
            you can restore, and every pitch and template Showrunner writes for you.
          </p>
          <button
            type="button"
            onClick={onRequireAccount}
            className="mt-5 rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#162C49]"
          >
            Create a free account
          </button>
        </section>
      ) : (
        <>
          {loadError && (
            <div className="flex items-center justify-between rounded-lg border border-[#9E2A2B]/30 bg-[#9E2A2B]/5 px-4 py-3 text-sm text-[#9E2A2B]">
              {loadError}
              <button type="button" onClick={() => void refresh()} className="font-medium underline">
                Retry
              </button>
            </div>
          )}

          {/* Files */}
          <Card
            title="Files"
            icon={<Upload className="h-4 w-4 text-[#1E3A5F]" />}
            action={
              storage && (
                <span className="text-xs text-[#5C5852]">
                  {formatBytes(storage.usedBytes)} of {formatBytes(storage.limitBytes)} used
                </span>
              )
            }
          >
            {storage && (
              <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-[#F2EFE9]">
                <div
                  className={`h-full rounded-full ${storagePct > 90 ? 'bg-[#9E2A2B]' : 'bg-[#1E3A5F]'}`}
                  style={{ width: `${storagePct}%` }}
                />
              </div>
            )}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                if (e.dataTransfer.files.length) void uploadFiles(e.dataTransfer.files);
              }}
              className={`flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors ${
                dragOver ? 'border-[#1E3A5F] bg-[#F2EFE9]' : 'border-[#E5E0D5]'
              }`}
            >
              {uploading ? (
                <p className="inline-flex items-center gap-2 text-sm text-[#5C5852]">
                  <Loader2 className="h-4 w-4 animate-spin" /> Uploading {uploading}…
                </p>
              ) : (
                <>
                  <p className="text-sm text-[#5C5852]">
                    Drop files here, or{' '}
                    <button type="button" onClick={() => fileInput.current?.click()} className="font-medium text-[#1E3A5F] underline">
                      choose files
                    </button>
                  </p>
                  <p className="text-xs text-[#9A9389]">
                    Manuscripts, Fountain/Final Draft scripts, PDFs, Word, images and audio · up to{' '}
                    {storage ? formatBytes(storage.maxFileBytes) : '50 MB'} each. Showrunner can read text, Markdown and Fountain
                    files.
                  </p>
                  <label className="text-xs text-[#5C5852]">
                    File type:{' '}
                    <select
                      value={uploadKind}
                      onChange={(e) => setUploadKind(e.target.value as AssetKind | 'auto')}
                      className="ml-1 rounded-md border border-[#E5E0D5] bg-white px-2 py-1 text-xs"
                    >
                      <option value="auto">Detect automatically</option>
                      {KIND_OPTIONS.map((k) => (
                        <option key={k.value} value={k.value}>
                          {k.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              <input
                ref={fileInput}
                type="file"
                multiple
                hidden
                onChange={(e) => {
                  if (e.target.files?.length) void uploadFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            {assets.length > 0 && (
              <ul className="mt-4 divide-y divide-[#F2EFE9]">
                {assets.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{a.fileName}</p>
                      <p className="text-xs text-[#9A9389]">
                        {KIND_OPTIONS.find((k) => k.value === a.kind)?.label || a.kind} · {formatBytes(a.sizeBytes)} · {when(a.createdAt)}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => onAskShowrunner(`Read ${a.fileName} and give me your top notes on it.`)}
                        className="rounded-md border border-[#D8D1C4] px-2.5 py-1 text-xs hover:bg-[#F2EFE9]"
                      >
                        Review
                      </button>
                      <button
                        type="button"
                        onClick={() => void downloadAsset(a)}
                        aria-label={`Download ${a.fileName}`}
                        className="rounded-md border border-[#D8D1C4] px-2 py-1 hover:bg-[#F2EFE9]"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeAsset(a)}
                        aria-label={`Delete ${a.fileName}`}
                        className="rounded-md border border-[#D8D1C4] px-2 py-1 text-[#9E2A2B] hover:bg-[#9E2A2B]/5"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <div className="grid gap-6 xl:grid-cols-2">
            {/* Documents */}
            <Card title="Documents" icon={<FileText className="h-4 w-4 text-[#1E3A5F]" />}>
              {documents.length === 0 ? (
                <p className="text-sm text-[#5C5852]">
                  Pitches, query letters and filled templates from Showrunner are saved here automatically.
                </p>
              ) : (
                <ul className="space-y-2">
                  {documents.map((d) => (
                    <li key={d.id} className="rounded-lg border border-[#E5E0D5]">
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                        <button type="button" onClick={() => setOpenDoc(openDoc === d.id ? null : d.id)} className="min-w-0 text-left">
                          <p className="truncate text-sm font-medium">{d.title}</p>
                          <p className="text-xs text-[#9A9389]">
                            {d.status === 'final' ? 'Final' : 'Draft'} · updated {when(d.updatedAt)}
                          </p>
                        </button>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void toggleFinal(d)}
                            className="rounded-md border border-[#D8D1C4] px-2.5 py-1 text-xs hover:bg-[#F2EFE9]"
                          >
                            {d.status === 'final' ? 'Mark draft' : 'Mark final'}
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadText(`${d.title.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'document'}.md`, d.body)}
                            aria-label={`Download ${d.title}`}
                            className="rounded-md border border-[#D8D1C4] px-2 py-1 hover:bg-[#F2EFE9]"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeDocument(d)}
                            aria-label={`Delete ${d.title}`}
                            className="rounded-md border border-[#D8D1C4] px-2 py-1 text-[#9E2A2B] hover:bg-[#9E2A2B]/5"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      {openDoc === d.id && (
                        <div
                          className="stori-prose stori-prose-compact border-t border-[#E5E0D5] px-4 py-3"
                          dangerouslySetInnerHTML={{ __html: renderMarkdown(d.body) }}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* Versions */}
            <Card title="Version history" icon={<History className="h-4 w-4 text-[#1E3A5F]" />}>
              <div className="flex gap-2">
                <input
                  value={versionLabel}
                  onChange={(e) => setVersionLabel(e.target.value)}
                  maxLength={140}
                  placeholder="Label, e.g. Draft 2 sent to editor"
                  className="min-w-0 flex-1 rounded-lg border border-[#E5E0D5] px-3 py-2 text-sm focus:border-[#1E3A5F] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void saveVersion()}
                  className="rounded-lg bg-[#1E3A5F] px-4 py-2 text-sm font-medium text-white hover:bg-[#162C49]"
                >
                  Save version
                </button>
              </div>
              <p className="mt-2 text-xs text-[#9A9389]">
                Stori also saves automatically every 30 minutes while you work, and before any Showrunner change you apply.
              </p>
              {versions.length > 0 && (
                <ul className="mt-3 max-h-80 divide-y divide-[#F2EFE9] overflow-y-auto">
                  {versions.map((v) => (
                    <li key={v.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm">{v.label || 'Untitled version'}</p>
                        <p className="text-xs text-[#9A9389]">
                          {when(v.createdAt)} · {v.source} · {v.wordCount.toLocaleString()} words
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void restoreVersion(v)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#D8D1C4] px-2.5 py-1 text-xs hover:bg-[#F2EFE9]"
                      >
                        <RotateCcw className="h-3 w-3" /> Restore
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          {/* Activity */}
          <Card
            title="Activity"
            icon={<History className="h-4 w-4 text-[#1E3A5F]" />}
            action={loading ? <Loader2 className="h-4 w-4 animate-spin text-[#9A9389]" /> : undefined}
          >
            {activity.length === 0 ? (
              <p className="text-sm text-[#5C5852]">Uploads, saved versions, restores and approved AI drafts appear here.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {activity.map((a) => (
                  <li key={a.id} className="flex justify-between gap-4">
                    <span>
                      {ACTIVITY_LABEL[a.action] || a.action}
                      {typeof a.detail.fileName === 'string' && ` · ${a.detail.fileName}`}
                      {typeof a.detail.title === 'string' && ` · ${a.detail.title}`}
                      {typeof a.detail.label === 'string' && a.detail.label && ` · ${a.detail.label}`}
                    </span>
                    <span className="shrink-0 text-xs text-[#9A9389]">{when(a.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
