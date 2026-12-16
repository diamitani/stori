import React, { useState } from 'react';
import { Download, Upload } from 'lucide-react';
import {
  exportProjectAsBackup,
  exportProjectAsEpub,
  exportProjectAsFountain,
  exportProjectAsPdf,
} from '../lib/exporters';
import type { StoryProject } from '../types/stori';

interface ExportStudioProps {
  project: StoryProject;
  onImportProject: (project: StoryProject) => void;
  onNotify: (msg: string) => void;
}

export function ExportStudio({ project, onImportProject, onNotify }: ExportStudioProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runExport(id: string, fn: () => Promise<void> | void, successMsg: string) {
    setBusyId(id);
    setError(null);
    try {
      await fn();
      onNotify(successMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to prepare download.');
    } finally {
      setBusyId(null);
    }
  }

  function handleRestoreBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as StoryProject;
        if (!parsed.id || !parsed.title) {
          throw new Error('This file does not look like a Stori project backup.');
        }
        onImportProject(parsed);
        onNotify(`Loaded "${parsed.title}" into your studio.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to read backup file.');
      }
    };
    reader.readAsText(file);
  }

  async function handleDownloadStudioPack() {
    setBusyId('pack');
    setError(null);
    try {
      const response = await fetch('/api/studio/package.zip');
      if (!response.ok) throw new Error('Unable to download studio pack right now.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'stori-studio-pack.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onNotify('Portable Studio Pack downloaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-[#E5E0D5] pb-5">
        <h2 className="font-editorial text-3xl font-semibold tracking-tight text-[#181715]">
          Export &amp; Delivery
        </h2>
        <p className="mt-1 text-sm text-[#5C5852]">
          Download publication-ready books, formatted scripts, production briefs, or portable
          backups for <span className="font-medium text-[#181715]">{project.title}</span>.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-[#9E2A2B]/30 bg-[#9E2A2B]/5 px-4 py-2.5 text-xs text-[#9E2A2B]">
          {error}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {/* EPUB 3 Book Export */}
        <div className="flex flex-col justify-between rounded-xl border border-[#E5E0D5] bg-white p-6">
          <div>
            <p className="text-xs text-[#5C5852]">E-Book Publishing</p>
            <h3 className="mt-1 font-editorial text-2xl font-semibold text-[#181715]">
              EPUB 3 Manuscript (.epub)
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#5C5852]">
              Compatible with Apple Books, Kindle Direct Publishing, Kobo, and e-readers. Includes
              your cover artwork, title page, table of contents, and all chapters.
            </p>
          </div>
          <div className="mt-6">
            <button
              type="button"
              disabled={busyId !== null}
              onClick={() =>
                runExport('epub', () => exportProjectAsEpub(project), 'EPUB 3 book downloaded.')
              }
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#162C49] disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {busyId === 'epub' ? 'Building EPUB...' : 'Download ePub Book'}
            </button>
          </div>
        </div>

        {/* Book Manuscript PDF */}
        <div className="flex flex-col justify-between rounded-xl border border-[#E5E0D5] bg-white p-6">
          <div>
            <p className="text-xs text-[#5C5852]">Print &amp; Reader Proof</p>
            <h3 className="mt-1 font-editorial text-2xl font-semibold text-[#181715]">
              Book Manuscript PDF (.pdf)
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#5C5852]">
              Clean serif reading edition opening with your full cover jacket, title page, logline,
              and chapter-by-chapter pagination for beta readers or literary agents.
            </p>
          </div>
          <div className="mt-6">
            <button
              type="button"
              disabled={busyId !== null}
              onClick={() =>
                runExport(
                  'pdf-book',
                  () => exportProjectAsPdf(project, 'manuscript'),
                  'Manuscript PDF downloaded.'
                )
              }
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#162C49] disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {busyId === 'pdf-book' ? 'Typesetting PDF...' : 'Download Book PDF'}
            </button>
          </div>
        </div>

        {/* Industry Screenplay PDF & Fountain */}
        <div className="flex flex-col justify-between rounded-xl border border-[#E5E0D5] bg-white p-6">
          <div>
            <p className="text-xs text-[#5C5852]">Film &amp; Television</p>
            <h3 className="mt-1 font-editorial text-2xl font-semibold text-[#181715]">
              Industry Screenplay (.pdf &amp; .fountain)
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#5C5852]">
              Formatted in 12pt Courier with proper Hollywood margins for table reads, plus a clean
              Fountain file you can open directly in Final Draft, Highland, or Fade In.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busyId !== null}
              onClick={() =>
                runExport(
                  'pdf-script',
                  () => exportProjectAsPdf(project, 'screenplay'),
                  'Formatted screenplay PDF downloaded.'
                )
              }
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#181715] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#2F2D2A] disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {busyId === 'pdf-script' ? 'Formatting...' : 'Screenplay PDF'}
            </button>
            <button
              type="button"
              disabled={busyId !== null}
              onClick={() =>
                runExport(
                  'fountain',
                  () => exportProjectAsFountain(project),
                  'Fountain script downloaded.'
                )
              }
              className="whitespace-nowrap rounded-lg border border-[#D8D1C4] bg-white px-4 py-2.5 text-sm font-medium text-[#181715] hover:bg-[#FAF8F4]"
            >
              Fountain File (.fountain)
            </button>
          </div>
        </div>

        {/* SAG-AFTRA Production Development Packet */}
        <div className="flex flex-col justify-between rounded-xl border border-[#E5E0D5] bg-white p-6">
          <div>
            <p className="text-xs text-[#5C5852]">Financiers &amp; Signatories</p>
            <h3 className="mt-1 font-editorial text-2xl font-semibold text-[#181715]">
              Production Development Packet (.pdf)
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#5C5852]">
              Executive summary, matched SAG-AFTRA agreement tier, cast scale and P&amp;H estimates,
              shooting milestones, and AI Digital Replica consent checklist.
            </p>
          </div>
          <div className="mt-6">
            <button
              type="button"
              disabled={busyId !== null}
              onClick={() =>
                runExport(
                  'pdf-prod',
                  () => exportProjectAsPdf(project, 'production'),
                  'Production development packet downloaded.'
                )
              }
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#181715] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#2F2D2A] disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {busyId === 'pdf-prod' ? 'Compiling Packet...' : 'Download Production PDF'}
            </button>
          </div>
        </div>
      </div>

      {/* Backup, Restore & Complete Studio Pack */}
      <div className="rounded-xl border border-[#E5E0D5] bg-[#F2EFE9] p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-editorial text-lg font-semibold text-[#181715]">
              Personal Backups &amp; Portable Studio Pack
            </h3>
            <p className="mt-1 text-xs text-[#5C5852]">
              Save an offline copy of your project, restore a previous backup, or download your
              complete creative team &amp; SAG-AFTRA reference pack.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                runExport('backup', () => exportProjectAsBackup(project), 'Project backup saved.')
              }
              className="whitespace-nowrap rounded-lg border border-[#D8D1C4] bg-white px-4 py-2 text-xs font-medium text-[#181715] hover:bg-[#FAF8F4]"
            >
              Save Project Backup
            </button>

            <label className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D8D1C4] bg-white px-4 py-2 text-xs font-medium text-[#181715] hover:bg-[#FAF8F4]">
              <Upload className="h-3.5 w-3.5" />
              Restore Backup
              <input type="file" accept=".json,application/json" onChange={handleRestoreBackup} className="hidden" />
            </label>

            <button
              type="button"
              disabled={busyId !== null}
              onClick={handleDownloadStudioPack}
              className="whitespace-nowrap rounded-lg border border-[#1E3A5F] bg-white px-4 py-2 text-xs font-medium text-[#1E3A5F] hover:bg-[#1E3A5F]/5 disabled:opacity-60"
            >
              {busyId === 'pack' ? 'Packaging...' : 'Download Studio Pack (.zip)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
