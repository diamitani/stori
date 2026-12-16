import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Download, ExternalLink, FileText, Search, Sparkles, Wrench } from 'lucide-react';
import { storiApi } from '../lib/api';
import { renderMarkdown } from '../lib/markdown';
import type { ResourceDocument, ResourceKind, ResourceSummary } from '../types/stori';
import { StoriLogo } from './StoriLogo';

interface ResourcesHubProps {
  slug: string | null;
  isSignedIn: boolean;
  onSelect: (slug: string | null) => void;
  onHome: () => void;
  onEnterStudio: () => void;
  onAskShowrunner: (prompt: string) => void;
}

const KIND_LABEL: Record<ResourceKind, string> = { article: 'Article', template: 'Template', doc: 'Docs' };
const KIND_ICON: Record<ResourceKind, React.ReactNode> = {
  article: <BookOpen className="h-3.5 w-3.5" />,
  template: <FileText className="h-3.5 w-3.5" />,
  doc: <Wrench className="h-3.5 w-3.5" />,
};

export function ResourcesHub({ slug, isSignedIn, onSelect, onHome, onEnterStudio, onAskShowrunner }: ResourcesHubProps) {
  const [resources, setResources] = useState<ResourceSummary[]>([]);
  const [filter, setFilter] = useState<ResourceKind | 'all'>('all');
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<{ slug: string; heading: string; excerpt: string }[] | null>(null);
  const [doc, setDoc] = useState<ResourceDocument | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    storiApi
      .listResources()
      .then((r) => setResources(r.resources))
      .catch(() => setError('Could not load the library. Please refresh.'));
  }, []);

  useEffect(() => {
    setDoc(null);
    if (!slug) return;
    storiApi
      .getResource(slug)
      .then((r) => {
        setDoc(r.resource);
        document.title = `${r.resource.title} · Stori Resources`;
      })
      .catch(() => setError('That resource could not be found.'));
    window.scrollTo({ top: 0 });
  }, [slug]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setHits(null);
      return;
    }
    const t = window.setTimeout(() => {
      storiApi
        .searchResources(q)
        .then((r) => setHits(r.hits))
        .catch(() => setHits([]));
    }, 250);
    return () => window.clearTimeout(t);
  }, [query]);

  const visible = useMemo(() => {
    let list = filter === 'all' ? resources : resources.filter((r) => r.kind === filter);
    if (hits) {
      const order = new Map<string, number>();
      hits.forEach((h, i) => !order.has(h.slug) && order.set(h.slug, i));
      list = list.filter((r) => order.has(r.slug)).sort((a, b) => order.get(a.slug)! - order.get(b.slug)!);
    }
    return list;
  }, [resources, filter, hits]);

  const html = useMemo(() => (doc ? renderMarkdown(doc.body) : ''), [doc]);
  const related = useMemo(
    () =>
      doc
        ? resources
            .filter((r) => r.slug !== doc.slug && (r.category === doc.category || r.tags.some((t) => doc.tags.includes(t))))
            .slice(0, 4)
        : [],
    [doc, resources]
  );

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#181715]">
      <header className="sticky top-0 z-30 border-b border-[#E5E0D5] bg-[#FAF8F4]/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-4 lg:px-10">
          <button type="button" onClick={onHome} aria-label="Stori home" className="shrink-0">
            <StoriLogo size="md" />
          </button>
          <nav className="hidden items-center gap-6 text-sm font-medium text-[#5C5852] md:flex">
            <button type="button" onClick={() => onSelect(null)} className="text-[#181715]">
              Resources
            </button>
            <button type="button" onClick={onHome} className="hover:text-[#181715]">
              Product
            </button>
          </nav>
          <button
            type="button"
            onClick={() => onEnterStudio()}
            className="whitespace-nowrap rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#162C49]"
          >
            {isSignedIn ? 'Open Studio' : 'Start Writing'}
          </button>
        </div>
      </header>

      {error && (
        <div className="mx-auto mt-6 max-w-3xl rounded-lg border border-[#9E2A2B]/30 bg-[#9E2A2B]/5 px-4 py-3 text-sm text-[#9E2A2B]">
          {error}
        </div>
      )}

      {slug && doc ? (
        <article className="mx-auto grid max-w-7xl gap-12 px-6 py-12 lg:grid-cols-12 lg:px-10">
          <div className="lg:col-span-8">
            <button
              type="button"
              onClick={() => onSelect(null)}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5C5852] hover:text-[#181715]"
            >
              <ArrowLeft className="h-4 w-4" /> All resources
            </button>
            <p className="mt-6 flex items-center gap-1.5 text-xs font-medium text-[#1E3A5F]">
              {KIND_ICON[doc.kind]} {KIND_LABEL[doc.kind]} · {doc.category} · {doc.readingMinutes} min read
            </p>
            <h1 className="mt-2 font-editorial text-4xl font-semibold tracking-tight">{doc.title}</h1>
            <p className="mt-3 text-lg text-[#5C5852]">{doc.summary}</p>
            {doc.updated && <p className="mt-2 text-xs text-[#9A9389]">Updated {doc.updated}</p>}

            {doc.kind === 'template' && (
              <div className="mt-6 flex flex-wrap gap-3">
                <a
                  href={`/api/resources/${doc.slug}/download`}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#D8D1C4] bg-white px-4 py-2.5 text-sm font-medium hover:bg-[#F2EFE9]"
                >
                  <Download className="h-4 w-4" /> Download template (.md)
                </a>
                <button
                  type="button"
                  onClick={() => onAskShowrunner(`Fill the "${doc.title}" template (${doc.slug}) for this project.`)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A5F] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#162C49]"
                >
                  <Sparkles className="h-4 w-4" /> Fill it in with Showrunner
                </button>
              </div>
            )}

            <div className="stori-prose mt-10" dangerouslySetInnerHTML={{ __html: html }} />
          </div>

          <aside className="space-y-6 lg:col-span-4">
            {doc.sources.length > 0 && (
              <div className="rounded-xl border border-[#E5E0D5] bg-white p-5">
                <p className="text-xs font-semibold">Official sources</p>
                <ul className="mt-3 space-y-2.5 text-sm">
                  {doc.sources.map((s) => (
                    <li key={s.url}>
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-start gap-1.5 text-[#1E3A5F] hover:underline"
                      >
                        <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        {s.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="rounded-xl border border-[#E5E0D5] bg-[#181715] p-5 text-[#FAF8F4]">
              <p className="font-editorial text-lg font-semibold">Apply this to your story</p>
              <p className="mt-1.5 text-sm text-[#D9D4CB]">
                Showrunner reads this guide and your project, then gives you specific, cited next steps.
              </p>
              <button
                type="button"
                onClick={() => onAskShowrunner(`Using "${doc.title}", review my project and tell me what to fix first.`)}
                className="mt-4 rounded-lg bg-[#FAF8F4] px-4 py-2 text-sm font-medium text-[#181715] hover:bg-white"
              >
                Ask Showrunner
              </button>
            </div>
            {related.length > 0 && (
              <div className="rounded-xl border border-[#E5E0D5] bg-white p-5">
                <p className="text-xs font-semibold">Related</p>
                <ul className="mt-3 space-y-3">
                  {related.map((r) => (
                    <li key={r.slug}>
                      <button type="button" onClick={() => onSelect(r.slug)} className="text-left text-sm hover:text-[#1E3A5F]">
                        <span className="block text-[11px] text-[#9A9389]">{KIND_LABEL[r.kind]}</span>
                        {r.title}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
        </article>
      ) : (
        <main className="mx-auto max-w-7xl px-6 py-14 lg:px-10">
          <p className="text-sm font-medium text-[#1E3A5F]">Resources</p>
          <h1 className="mt-2 max-w-3xl font-editorial text-4xl font-semibold tracking-tight md:text-5xl">
            Guides, templates and docs for writers and indie producers
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-[#5C5852]">
            Practical craft and business knowledge — loglines to query letters, copyright to SAG-AFTRA
            agreements — with official sources. The same library grounds every Showrunner answer.
          </p>

          <div className="mt-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex rounded-lg bg-[#F2EFE9] p-1 text-sm">
              {(['all', 'article', 'template', 'doc'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter(k)}
                  className={`rounded-md px-4 py-2 font-medium ${
                    filter === k ? 'bg-white text-[#181715] shadow-xs' : 'text-[#5C5852] hover:text-[#181715]'
                  }`}
                >
                  {k === 'all' ? 'All' : k === 'doc' ? 'Docs' : `${KIND_LABEL[k]}s`}
                </button>
              ))}
            </div>
            <label className="relative w-full md:w-96">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9A9389]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search: query letter, copyright, SAG-AFTRA…"
                className="w-full rounded-lg border border-[#E5E0D5] bg-white py-2.5 pr-3 pl-10 text-sm focus:border-[#1E3A5F] focus:outline-none"
              />
            </label>
          </div>

          {hits && hits.length === 0 && (
            <p className="mt-10 text-sm text-[#5C5852]">No matches. Try different words — or ask Showrunner.</p>
          )}

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((r) => {
              const hit = hits?.find((h) => h.slug === r.slug);
              return (
                <button
                  key={r.slug}
                  type="button"
                  onClick={() => onSelect(r.slug)}
                  className="group flex flex-col rounded-xl border border-[#E5E0D5] bg-white p-6 text-left transition-shadow hover:shadow-md"
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E3A5F]">
                    {KIND_ICON[r.kind]} {KIND_LABEL[r.kind]} · {r.category}
                  </span>
                  <span className="mt-3 font-editorial text-xl font-semibold leading-snug group-hover:text-[#1E3A5F]">
                    {r.title}
                  </span>
                  <span className="mt-2 line-clamp-3 text-sm text-[#5C5852]">
                    {hit ? `${hit.heading}: ${hit.excerpt.replace(/[#*|>`-]/g, ' ').slice(0, 180)}…` : r.summary}
                  </span>
                  <span className="mt-auto pt-4 text-xs text-[#9A9389]">
                    {r.readingMinutes} min{r.sources.length ? ` · ${r.sources.length} official source${r.sources.length > 1 ? 's' : ''}` : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </main>
      )}
    </div>
  );
}
