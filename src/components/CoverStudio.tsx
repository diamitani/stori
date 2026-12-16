import React, { useMemo, useState } from 'react';
import { RefreshCw, Upload } from 'lucide-react';
import { GALLERY_COVERS } from '../data/sampleProjects';
import { storiApi } from '../lib/api';
import type { CoverArtConfig, StoryProject } from '../types/stori';

interface CoverStudioProps {
  project: StoryProject;
  authToken: string | null;
  onUpdateCover: (cover: CoverArtConfig) => void;
  onNotify: (msg: string) => void;
}

const PALETTES: {
  id: CoverArtConfig['palette'];
  label: string;
  bg: string;
  text: string;
  accent: string;
}[] = [
  { id: 'parchment-indigo', label: 'Parchment & Indigo', bg: '#F5F0E6', text: '#181715', accent: '#1E3A5F' },
  { id: 'noir-slate', label: 'Cinema Noir', bg: '#14181F', text: '#FAF8F4', accent: '#D9C9B4' },
  { id: 'ivory-oxblood', label: 'Ivory & Oxblood', bg: '#FAF6EE', text: '#181715', accent: '#7C2327' },
  { id: 'forest-linen', label: 'Forest & Linen', bg: '#F3F1EA', text: '#181715', accent: '#1F4536' },
];

export function CoverStudio({ project, authToken, onUpdateCover, onNotify }: CoverStudioProps) {
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cover = project.coverArt;

  const activePalette = PALETTES.find((p) => p.id === cover.palette) || PALETTES[0];

  const svgDataUri = useMemo(() => {
    if (!cover.svgMarkup) return null;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cover.svgMarkup)}`;
  }, [cover.svgMarkup]);

  async function handleGenerateCover() {
    setGenerating(true);
    setError(null);
    try {
      const res = await storiApi.designCoverArt(
        {
          title: project.title,
          genre: project.genre,
          tone: project.tone,
          logline: project.logline || project.premise,
          artDirectionPrompt: cover.artDirectionPrompt,
          palette: cover.palette,
        },
        authToken
      );
      onUpdateCover({
        ...cover,
        mode: 'ai-svg',
        svgMarkup: res.svgMarkup,
      });
      onNotify('Custom editorial cover art generated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not design cover art right now.');
    } finally {
      setGenerating(false);
    }
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file (JPG, PNG, or WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateCover({
          ...cover,
          mode: 'upload',
          imageUrl: reader.result,
        });
        onNotify('Custom cover artwork uploaded.');
      }
    };
    reader.readAsDataURL(file);
  }

  const hasPhotoOverlay =
    (cover.mode === 'gallery' || cover.mode === 'upload') && Boolean(cover.imageUrl);

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      {/* Live 3:4 Book / Poster Preview */}
      <div className="flex flex-col items-center lg:col-span-5">
        <div
          className="relative aspect-[3/4] w-full max-w-[340px] overflow-hidden rounded-xl border border-[#E5E0D5] shadow-md"
          style={{ backgroundColor: activePalette.bg }}
        >
          {cover.mode === 'ai-svg' && svgDataUri && (
            <img
              src={svgDataUri}
              alt={`${project.title} custom editorial illustration`}
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}

          {hasPhotoOverlay && (
            <img
              src={cover.imageUrl}
              alt={`${project.title} cover artwork`}
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}

          {cover.mode === 'typographic' && (
            <div
              className="pointer-events-none absolute inset-5 rounded-sm border"
              style={{ borderColor: activePalette.accent }}
            />
          )}

          {/* Measured contrast scrim when overlaid on photography */}
          {hasPhotoOverlay && (
            <>
              <div className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-gradient-to-b from-black/75 via-black/35 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
            </>
          )}

          <div
            className="relative z-10 flex h-full flex-col justify-between p-8 text-center"
            style={{
              color: hasPhotoOverlay
                ? '#FAF8F4'
                : cover.palette === 'noir-slate'
                ? '#FAF8F4'
                : '#181715',
            }}
          >
            <div className="pt-2">
              <h3 className="font-editorial text-2xl leading-tight font-semibold tracking-tight">
                {project.title || 'Untitled Story'}
              </h3>
              {cover.subtitle && (
                <p className="mt-2 font-editorial text-xs italic opacity-85">{cover.subtitle}</p>
              )}
            </div>

            <p className="pb-1 text-xs font-medium tracking-[0.16em] uppercase opacity-90">
              {cover.authorName || 'Author Name'}
            </p>
          </div>
        </div>
        <p className="mt-3 text-xs text-[#5C5852]">
          3:4 Cover Jacket · Included automatically in ePub &amp; PDF exports
        </p>
      </div>

      {/* Controls */}
      <div className="space-y-6 rounded-xl border border-[#E5E0D5] bg-white p-6 lg:col-span-7">
        <div>
          <h3 className="font-editorial text-xl font-semibold text-[#181715]">Cover Art Studio</h3>
          <p className="mt-1 text-sm text-[#5C5852]">
            Customize typography, choose an editorial jacket, upload your own artwork, or design a
            fresh illustration from your story’s themes.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#181715]">Author or Writer Credit</label>
            <input
              type="text"
              value={cover.authorName}
              onChange={(e) => onUpdateCover({ ...cover, authorName: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-3 py-2 text-sm text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#181715]">Cover Subtitle</label>
            <input
              type="text"
              value={cover.subtitle}
              onChange={(e) => onUpdateCover({ ...cover, subtitle: e.target.value })}
              placeholder="A Novel / Original Screenplay"
              className="mt-1.5 w-full rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-3 py-2 text-sm text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
        </div>

        {/* Palette Selection */}
        <div>
          <p className="text-xs font-medium text-[#181715]">Color Palette</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {PALETTES.map((pal) => (
              <button
                key={pal.id}
                type="button"
                onClick={() => onUpdateCover({ ...cover, palette: pal.id })}
                className={`flex items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  cover.palette === pal.id
                    ? 'border-[#1E3A5F] bg-[#1E3A5F]/5 text-[#181715]'
                    : 'border-[#E5E0D5] bg-white text-[#5C5852] hover:text-[#181715]'
                }`}
              >
                <span
                  className="h-3.5 w-3.5 rounded-full border border-black/15"
                  style={{ backgroundColor: pal.accent }}
                />
                {pal.label}
              </button>
            ))}
          </div>
        </div>

        {/* AI Cover Art Direction */}
        <div className="border-t border-[#E5E0D5] pt-5">
          <label className="block text-xs font-medium text-[#181715]">
            Art Direction Prompt for Custom Cover Illustration
          </label>
          <textarea
            rows={2}
            value={cover.artDirectionPrompt}
            onChange={(e) => onUpdateCover({ ...cover, artDirectionPrompt: e.target.value })}
            placeholder="Describe a visual symbol, landscape, or architectural focal point..."
            className="mt-1.5 w-full rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] px-3 py-2 text-sm text-[#181715] focus:border-[#1E3A5F] focus:outline-none"
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateCover}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#1E3A5F] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#162C49] disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />
              {generating ? 'Designing Cover...' : 'Generate Editorial Cover'}
            </button>

            <button
              type="button"
              onClick={() => onUpdateCover({ ...cover, mode: 'typographic' })}
              className="whitespace-nowrap rounded-lg border border-[#D8D1C4] bg-white px-4 py-2 text-sm font-medium text-[#181715] transition-colors hover:bg-[#FAF8F4]"
            >
              Classic Typographic Cover
            </button>

            <label className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border border-[#D8D1C4] bg-white px-4 py-2 text-sm font-medium text-[#181715] transition-colors hover:bg-[#FAF8F4]">
              <Upload className="h-4 w-4" />
              Upload Image
              <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>
          {error && <p className="mt-2 text-xs text-[#9E2A2B]">{error}</p>}
        </div>

        {/* Studio Gallery Presets */}
        <div className="border-t border-[#E5E0D5] pt-5">
          <p className="text-xs font-medium text-[#181715]">Studio Editorial Artwork</p>
          <div className="mt-2.5 grid grid-cols-3 gap-3">
            {GALLERY_COVERS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onUpdateCover({
                    ...cover,
                    mode: 'gallery',
                    imageUrl: preset.url,
                  })
                }
                className={`group overflow-hidden rounded-lg border text-left transition-colors ${
                  cover.mode === 'gallery' && cover.imageUrl === preset.url
                    ? 'border-[#1E3A5F] ring-1 ring-[#1E3A5F]'
                    : 'border-[#E5E0D5] hover:border-[#BDB4A3]'
                }`}
              >
                <img
                  src={preset.url}
                  alt={preset.label}
                  referrerPolicy="no-referrer"
                  className="aspect-[3/4] w-full object-cover"
                />
                <p className="truncate px-2.5 py-2 text-xs font-medium text-[#181715]">
                  {preset.label}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
