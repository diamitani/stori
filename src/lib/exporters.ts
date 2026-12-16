import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import type { StoryProject } from '../types/stori';

function safeFileSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'stori-project'
  );
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function renderCoverPngBase64(project: StoryProject): Promise<string | null> {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1200;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const palettes: Record<string, { bg: string; accent: string; text: string; muted: string }> = {
    'parchment-indigo': { bg: '#F5F0E6', accent: '#1E3A5F', text: '#181715', muted: '#5C5852' },
    'noir-slate': { bg: '#14181F', accent: '#D9C9B4', text: '#FAF8F4', muted: '#A9B2BE' },
    'ivory-oxblood': { bg: '#FAF6EE', accent: '#7C2327', text: '#181715', muted: '#5C5852' },
    'forest-linen': { bg: '#F3F1EA', accent: '#1F4536', text: '#181715', muted: '#5C5852' },
  };
  const pal = palettes[project.coverArt.palette] || palettes['parchment-indigo'];

  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const loadImage = (src: string) =>
    new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

  if (project.coverArt.mode === 'ai-svg' && project.coverArt.svgMarkup) {
    const svgBlob = new Blob([project.coverArt.svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = await loadImage(url);
    URL.revokeObjectURL(url);
    if (img) {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }
  } else if (project.coverArt.imageUrl) {
    const img = await loadImage(project.coverArt.imageUrl);
    if (img) {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const grad = ctx.createLinearGradient(0, 0, 0, 480);
      grad.addColorStop(0, 'rgba(20, 20, 18, 0.72)');
      grad.addColorStop(1, 'rgba(20, 20, 18, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, 480);

      const bottomGrad = ctx.createLinearGradient(0, 920, 0, 1200);
      bottomGrad.addColorStop(0, 'rgba(20, 20, 18, 0)');
      bottomGrad.addColorStop(1, 'rgba(20, 20, 18, 0.75)');
      ctx.fillStyle = bottomGrad;
      ctx.fillRect(0, 920, canvas.width, 280);
    }
  } else {
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(56, 56, canvas.width - 112, canvas.height - 112);
  }

  const isDarkText =
    project.coverArt.mode === 'typographic' && project.coverArt.palette !== 'noir-slate';
  ctx.fillStyle = isDarkText ? pal.text : '#FAF8F4';
  ctx.textAlign = 'center';
  ctx.font = '600 66px Georgia, serif';

  const words = project.title.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > 740 && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  lines.slice(0, 3).forEach((l, i) => {
    ctx.fillText(l, canvas.width / 2, 175 + i * 76);
  });

  if (project.coverArt.subtitle) {
    ctx.font = '400 28px Georgia, serif';
    ctx.fillText(project.coverArt.subtitle, canvas.width / 2, 185 + lines.length * 76);
  }

  ctx.font = '500 30px sans-serif';
  ctx.fillText(
    (project.coverArt.authorName || 'Stori Author').toUpperCase(),
    canvas.width / 2,
    1105
  );

  return canvas.toDataURL('image/png').split(',')[1] || null;
}

export async function exportProjectAsEpub(project: StoryProject): Promise<void> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
  );

  const coverBase64 = await renderCoverPngBase64(project);
  const manifestItems: string[] = [
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    `<item id="style" href="style.css" media-type="text/css"/>`,
    `<item id="titlepage" href="title.xhtml" media-type="application/xhtml+xml"/>`,
  ];
  const spineItems: string[] = [`<itemref idref="titlepage"/>`];
  const navEntries: string[] = [`<li><a href="title.xhtml">Title Page</a></li>`];

  if (coverBase64) {
    zip.file('OEBPS/cover.png', coverBase64, { base64: true });
    manifestItems.push(
      `<item id="cover-img" href="cover.png" media-type="image/png" properties="cover-image"/>`
    );
  }

  zip.file(
    'OEBPS/style.css',
    `body { font-family: Georgia, serif; line-height: 1.7; color: #181715; margin: 5%; }
h1, h2 { font-weight: 600; }
.title-page { text-align: center; margin-top: 12%; }
.cover-img { max-width: 75%; height: auto; margin-bottom: 1.5rem; }
p { text-indent: 1.2em; margin: 0 0 0.9em 0; }
p.lead { text-indent: 0; font-style: italic; color: #5C5852; }`
  );

  zip.file(
    'OEBPS/title.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head><title>${escapeXml(project.title)}</title><link rel="stylesheet" href="style.css"/></head>
<body class="title-page">
  ${coverBase64 ? '<img src="cover.png" alt="Book Cover" class="cover-img"/>' : ''}
  <h1>${escapeXml(project.title)}</h1>
  <p class="lead">${escapeXml(project.coverArt.subtitle || project.genre)}</p>
  <p class="lead">By ${escapeXml(project.coverArt.authorName || 'Stori Author')}</p>
  ${project.logline ? `<p>${escapeXml(project.logline)}</p>` : ''}
</body>
</html>`
  );

  const chapters =
    project.chapters.length > 0
      ? project.chapters
      : [
          {
            id: 'outline_fallback',
            number: 1,
            title: 'Story Overview & Outline',
            summary: project.logline,
            content: [
              project.synopsis || project.premise,
              ...project.outline.map((b) => `${b.act} — ${b.title}: ${b.summary}`),
            ].join('\n\n'),
            status: 'draft' as const,
          },
        ];

  chapters.forEach((chapter, idx) => {
    const fileName = `chapter-${idx + 1}.xhtml`;
    const id = `ch${idx + 1}`;
    manifestItems.push(`<item id="${id}" href="${fileName}" media-type="application/xhtml+xml"/>`);
    spineItems.push(`<itemref idref="${id}"/>`);
    navEntries.push(
      `<li><a href="${fileName}">Chapter ${chapter.number}: ${escapeXml(chapter.title)}</a></li>`
    );

    const paragraphs = chapter.content
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => `<p>${escapeXml(p)}</p>`)
      .join('\n  ');

    zip.file(
      `OEBPS/${fileName}`,
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head><title>Chapter ${chapter.number}: ${escapeXml(chapter.title)}</title><link rel="stylesheet" href="style.css"/></head>
<body>
  <h2>Chapter ${chapter.number}: ${escapeXml(chapter.title)}</h2>
  ${paragraphs}
</body>
</html>`
    );
  });

  zip.file(
    'OEBPS/nav.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en">
<head><title>Table of Contents</title><link rel="stylesheet" href="style.css"/></head>
<body>
  <nav epub:type="toc">
    <h1>Contents</h1>
    <ol>
      ${navEntries.join('\n      ')}
    </ol>
  </nav>
</body>
</html>`
  );

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">urn:uuid:${escapeXml(project.id)}</dc:identifier>
    <dc:title>${escapeXml(project.title)}</dc:title>
    <dc:creator>${escapeXml(project.coverArt.authorName || 'Stori Author')}</dc:creator>
    <dc:language>en</dc:language>
    <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')}</meta>
  </metadata>
  <manifest>
    ${manifestItems.join('\n    ')}
  </manifest>
  <spine>
    ${spineItems.join('\n    ')}
  </spine>
</package>`
  );

  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' });
  triggerDownload(blob, `${safeFileSlug(project.title)}.epub`);
}

export async function exportProjectAsPdf(
  project: StoryProject,
  mode: 'manuscript' | 'screenplay' | 'production'
): Promise<void> {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  if (mode === 'screenplay') {
    // Industry screenplay PDF: Courier 12pt, 1.5" left (108pt), 1" right/top/bottom (72pt)
    doc.setFont('courier', 'normal');
    doc.setFontSize(12);

    // Title Page
    doc.setFontSize(18);
    doc.text(project.title.toUpperCase(), pageWidth / 2, 260, { align: 'center' });
    doc.setFontSize(12);
    doc.text('Written by', pageWidth / 2, 300, { align: 'center' });
    doc.text(project.coverArt.authorName || 'Stori Writer', pageWidth / 2, 322, {
      align: 'center',
    });
    if (project.logline) {
      const logLines = doc.splitTextToSize(project.logline, 380);
      doc.text(logLines, pageWidth / 2, 410, { align: 'center' });
    }

    doc.addPage();
    let y = 72;
    let pageNum = 1;

    const ensureSpace = (needed: number) => {
      if (y + needed > pageHeight - 72) {
        doc.addPage();
        pageNum += 1;
        doc.setFont('courier', 'normal');
        doc.setFontSize(11);
        doc.text(`${pageNum}.`, pageWidth - 72, 46, { align: 'right' });
        doc.setFontSize(12);
        y = 72;
      }
    };

    const scenes = project.scenes;
    if (scenes.length === 0) {
      doc.text('INT. STUDIO - DAY', 108, y);
      y += 24;
      doc.text(doc.splitTextToSize(project.synopsis || project.premise, 432), 108, y);
    } else {
      for (const scene of scenes) {
        for (const block of scene.blocks) {
          if (block.type === 'slugline') {
            ensureSpace(36);
            y += 10;
            doc.setFont('courier', 'bold');
            doc.text(block.text.toUpperCase(), 108, y);
            doc.setFont('courier', 'normal');
            y += 20;
          } else if (block.type === 'action') {
            const lines = doc.splitTextToSize(block.text, 432);
            ensureSpace(lines.length * 15 + 14);
            doc.text(lines, 108, y);
            y += lines.length * 15 + 12;
          } else if (block.type === 'character') {
            ensureSpace(28);
            y += 6;
            doc.text(block.text.toUpperCase(), 266, y);
            y += 14;
          } else if (block.type === 'parenthetical') {
            ensureSpace(18);
            doc.text(block.text, 224, y);
            y += 14;
          } else if (block.type === 'dialogue') {
            const lines = doc.splitTextToSize(block.text, 250);
            ensureSpace(lines.length * 14 + 12);
            doc.text(lines, 180, y);
            y += lines.length * 14 + 10;
          } else if (block.type === 'transition') {
            ensureSpace(26);
            doc.text(block.text.toUpperCase(), pageWidth - 72, y, { align: 'right' });
            y += 22;
          }
        }
      }
    }

    doc.save(`${safeFileSlug(project.title)}-screenplay.pdf`);
    return;
  }

  if (mode === 'production') {
    const plan = project.productionPlan;
    doc.setFont('times', 'bold');
    doc.setFontSize(22);
    doc.text(project.title, 64, 76);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(92, 88, 82);
    doc.text('Production & Development Plan — SAG-AFTRA Reference Summary', 64, 98);
    doc.setTextColor(24, 23, 21);

    let y = 132;
    const ensureSpace = (needed: number) => {
      if (y + needed > pageHeight - 64) {
        doc.addPage();
        y = 64;
      }
    };

    const addHeading = (label: string) => {
      ensureSpace(34);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text(label, 64, y);
      y += 18;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
    };

    const addBody = (text: string) => {
      const lines = doc.splitTextToSize(text, pageWidth - 128);
      ensureSpace(lines.length * 15 + 14);
      doc.text(lines, 64, y);
      y += lines.length * 15 + 12;
    };

    addHeading('1. Logline & Project Overview');
    addBody(project.logline || project.premise);

    addHeading('2. SAG-AFTRA Agreement Tier & Cast Projection');
    addBody(
      `Recommended Agreement: ${plan.recommendedAgreementName}\nTarget Budget: $${plan.totalBudget.toLocaleString()} | Shoot Days: ${plan.shootDays} | Principal Cast: ${plan.principalCastCount} | Runtime: ${plan.estimatedRuntimeMinutes} min\nEstimated Principal Scale Wages: $${plan.estimatedCastScaleTotal.toLocaleString()} | Estimated Pension & Health (~22%): $${plan.estimatedPensionHealth.toLocaleString()}`
    );

    if (plan.executiveSummary) {
      addHeading('3. Executive Development Strategy');
      addBody(plan.executiveSummary);
    }

    if (plan.scheduleMilestones.length > 0) {
      addHeading('4. Production Schedule Milestones');
      for (const m of plan.scheduleMilestones) {
        addBody(`${m.phase} (${m.duration}) — ${m.focus}`);
      }
    }

    if (plan.aiConsentChecklist.length > 0) {
      addHeading('5. AI & Digital Replica Consent Checklist');
      for (const item of plan.aiConsentChecklist) {
        addBody(`[${item.completed ? 'X' : ' '}] ${item.title}: ${item.requirement}`);
      }
    }

    doc.save(`${safeFileSlug(project.title)}-production-plan.pdf`);
    return;
  }

  // Book Manuscript PDF with Cover Page
  const coverBase64 = await renderCoverPngBase64(project);
  if (coverBase64) {
    doc.addImage(`data:image/png;base64,${coverBase64}`, 'PNG', 81, 66, 450, 600);
    doc.addPage();
  }

  doc.setFont('times', 'bold');
  doc.setFontSize(26);
  doc.text(project.title, pageWidth / 2, 180, { align: 'center' });
  doc.setFont('times', 'italic');
  doc.setFontSize(13);
  doc.text(project.coverArt.subtitle || project.genre, pageWidth / 2, 212, { align: 'center' });
  doc.setFont('times', 'normal');
  doc.setFontSize(12);
  doc.text(`By ${project.coverArt.authorName || 'Stori Author'}`, pageWidth / 2, 250, {
    align: 'center',
  });
  if (project.logline) {
    const lines = doc.splitTextToSize(project.logline, 400);
    doc.text(lines, pageWidth / 2, 320, { align: 'center' });
  }

  const chapters =
    project.chapters.length > 0
      ? project.chapters
      : [
          {
            id: 'fallback',
            number: 1,
            title: 'Synopsis & Story Outline',
            summary: project.logline,
            content: [
              project.synopsis || project.premise,
              ...project.outline.map((b) => `${b.act} — ${b.title}\n${b.summary}`),
            ].join('\n\n'),
            status: 'draft' as const,
          },
        ];

  for (const ch of chapters) {
    doc.addPage();
    let y = 96;
    doc.setFont('times', 'bold');
    doc.setFontSize(18);
    doc.text(`Chapter ${ch.number}: ${ch.title}`, 72, y);
    y += 34;
    doc.setFont('times', 'normal');
    doc.setFontSize(12);

    const paragraphs = ch.content
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    for (const para of paragraphs) {
      const lines = doc.splitTextToSize(para, pageWidth - 144);
      if (y + lines.length * 18 > pageHeight - 72) {
        doc.addPage();
        y = 72;
      }
      doc.text(lines, 72, y);
      y += lines.length * 18 + 12;
    }
  }

  doc.save(`${safeFileSlug(project.title)}-manuscript.pdf`);
}

export function exportProjectAsFountain(project: StoryProject): void {
  const header = [
    `Title: ${project.title}`,
    `Credit: Written by`,
    `Author: ${project.coverArt.authorName || 'Stori Writer'}`,
    `Draft date: ${new Date().toLocaleDateString()}`,
    '',
    '===',
    '',
  ].join('\n');

  const body = project.scenes
    .map((scene) =>
      scene.blocks
        .map((b) => {
          if (b.type === 'slugline') return `\n${b.text.toUpperCase()}\n`;
          if (b.type === 'character') return `\n${b.text.toUpperCase()}`;
          if (b.type === 'parenthetical') return b.text;
          if (b.type === 'dialogue') return `${b.text}\n`;
          if (b.type === 'transition') return `\n> ${b.text.toUpperCase()}\n`;
          return `\n${b.text}\n`;
        })
        .join('\n')
    )
    .join('\n');

  const blob = new Blob([header + body], { type: 'text/plain;charset=utf-8' });
  triggerDownload(blob, `${safeFileSlug(project.title)}.fountain`);
}

export function exportProjectAsBackup(project: StoryProject): void {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `${safeFileSlug(project.title)}-backup.json`);
}
