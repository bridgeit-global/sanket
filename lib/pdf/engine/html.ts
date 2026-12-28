import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { findPdfLinkSpans } from '@/lib/pdf/link-spans';
import { buildEmbeddedFontCss } from '@/lib/pdf/engine/fonts';
import {
  LETTER_FONT_STACK,
  PAPER_DIMENSIONS_MM,
  PDF_FONT_STACK,
  type PdfExportRequest,
  type PdfMarginMm,
  type PdfPaperFormat,
} from '@/lib/pdf/engine/types';

const PUBLIC_DIR = path.join(process.cwd(), 'public');

const printCss = (fontStack: string) => `
html, body {
  margin: 0 !important;
  padding: 0 !important;
  background: #fff !important;
  color: #000;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
/* One embedded font stack for every script; never fall back to host fonts. */
html, body, body * { font-family: ${fontStack} !important; }
body { position: relative; }
.pdf-document { position: relative; }
.pdf-export-root, .pdf-export-root * { overflow-wrap: anywhere; }
.pdf-export-root img { max-width: 100%; }
.pdf-export-root thead { display: table-header-group; }
.pdf-export-root tfoot { display: table-row-group; }
.pdf-export-root tr,
.pdf-export-root .pdf-day-header,
.pdf-export-root .pdf-avoid-break { break-inside: avoid; page-break-inside: avoid; }
`;

/** Break letters where the on-screen preview does (`paginateLetterContentRoot`). */
const LETTER_PAGE_BREAK_CSS = `
.pdf-export-root, .pdf-export-root * { orphans: 1; widows: 1; }
.right-tab:has(+ .right-tab), .right-tab:has(+ .right-tab-sign),
.signature-line:has(+ .signature-line) { break-after: avoid; }
.right-tab, .right-tab-sign, .signature-line { break-inside: avoid; }
`;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function sanitizeExportHtml(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object\b[^>]*>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed\b[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

export function htmlToVisibleText(html: string): string {
  return sanitizeExportHtml(html)
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|h[1-6]|li|table|section|header|footer)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\u00a0/g, ' ');
}

function mimeFromPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.svg') return 'image/svg+xml';
  return 'image/jpeg';
}

function publicFileFromUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('data:')) return null;
  let pathname = trimmed;
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      pathname = new URL(trimmed).pathname;
    }
  } catch {
    return null;
  }
  if (!pathname.startsWith('/')) return null;
  const resolved = path.normalize(path.join(PUBLIC_DIR, pathname));
  if (!resolved.startsWith(PUBLIC_DIR)) return null;
  return resolved;
}

export async function fileToDataUrl(filePath: string): Promise<string> {
  const bytes = await readFile(filePath);
  return `data:${mimeFromPath(filePath)};base64,${bytes.toString('base64')}`;
}

export async function inlinePublicImages(html: string): Promise<string> {
  const matches = [...html.matchAll(/\s(?:src|href)=["']([^"']+)["']/gi)];
  let next = html;
  const seen = new Set<string>();
  for (const match of matches) {
    const url = match[1] ?? '';
    if (seen.has(url)) continue;
    seen.add(url);
    const filePath = publicFileFromUrl(url);
    if (!filePath) continue;
    try {
      const dataUrl = await fileToDataUrl(filePath);
      next = next.split(url).join(dataUrl);
    } catch {
      // Keep the original URL if the asset is missing; validation will catch blank output.
    }
  }
  return next;
}

export async function resolveBackgroundImage(
  imageUrl: string | undefined,
): Promise<string | null> {
  if (!imageUrl) return null;
  if (imageUrl.startsWith('data:')) return imageUrl;
  const filePath = publicFileFromUrl(imageUrl);
  if (!filePath) return null;
  try {
    return await fileToDataUrl(filePath);
  } catch {
    return null;
  }
}

/** Turn URLs and Indian mobile numbers in text nodes into anchors. */
export function linkifyHtml(html: string): string {
  return html.replace(/>([^<]+)</g, (full, text: string) => {
    const spans = findPdfLinkSpans(text);
    if (spans.length === 0) return full;
    let cursor = 0;
    let linked = '';
    for (const span of spans) {
      linked += escapeHtml(text.slice(cursor, span.start));
      linked += `<a href="${escapeHtml(span.href)}">${escapeHtml(span.text)}</a>`;
      cursor = span.end;
    }
    linked += escapeHtml(text.slice(cursor));
    return `>${linked}<`;
  });
}

export function resolvePaperSize(
  format: PdfPaperFormat | undefined,
  orientation: 'portrait' | 'landscape' | undefined,
): { widthMm: number; heightMm: number } {
  const paper = PAPER_DIMENSIONS_MM[format ?? 'a4'];
  if (orientation === 'landscape') {
    return { widthMm: paper.heightMm, heightMm: paper.widthMm };
  }
  return paper;
}

export function resolveMargins(marginMm: PdfMarginMm | undefined): {
  top: number;
  right: number;
  bottom: number;
  left: number;
} {
  if (typeof marginMm === 'number') {
    const value = Math.max(0, Math.min(40, marginMm));
    return { top: value, right: value, bottom: value, left: value };
  }
  if (marginMm) {
    return {
      top: Math.max(0, Math.min(80, marginMm.top)),
      right: Math.max(0, Math.min(40, marginMm.right)),
      bottom: Math.max(0, Math.min(40, marginMm.bottom)),
      left: Math.max(0, Math.min(40, marginMm.left)),
    };
  }
  return { top: 10, right: 10, bottom: 10, left: 10 };
}

function cssString(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ')}"`;
}

const MM_TO_CSS_PX = 96 / 25.4;

export async function buildPdfDocumentHtml(
  request: PdfExportRequest,
): Promise<string> {
  const fontCss = await buildEmbeddedFontCss();
  const fontStack =
    request.typeface === 'letter' ? LETTER_FONT_STACK : PDF_FONT_STACK;
  const paper = resolvePaperSize(request.format, request.orientation);
  const margins = resolveMargins(request.marginMm);
  const headerLines = (request.header?.lines ?? [])
    .map((line) => line.trim())
    .filter(Boolean);
  const headerHeight = headerLines.length
    ? Math.max(0, Math.min(50, request.header?.heightMm ?? 18))
    : 0;
  const showPageNumbers = Boolean(request.footer?.showPageNumbers);
  const footerHeight = showPageNumbers
    ? Math.max(0, Math.min(30, request.footer?.heightMm ?? 12))
    : 0;
  const letterheadHeight = Math.max(
    0,
    Math.min(120, request.pageBackground?.headerHeightMm ?? 0),
  );
  const firstPageOnly = request.pageBackground?.firstPageOnly !== false;
  const background = await resolveBackgroundImage(
    request.pageBackground?.imageUrl,
  );

  const sanitized = linkifyHtml(
    await inlinePublicImages(sanitizeExportHtml(request.html)),
  );

  const baseTop = margins.top + headerHeight;
  const letterheadTop = letterheadHeight > 0 ? letterheadHeight + headerHeight : baseTop;
  const topMargin = firstPageOnly ? baseTop : letterheadTop;
  // First-page-only clearance is a spacer in the flow, not `@page :first`:
  // Chromium re-flows text to a different width when page boxes differ.
  const firstPageSpacerMm = Math.max(0, letterheadTop - topMargin);
  // With a page-number footer the footer band replaces the bottom margin.
  const bottomMargin = showPageNumbers ? footerHeight : margins.bottom;

  const contentWidthPx =
    (paper.widthMm - margins.left - margins.right) * MM_TO_CSS_PX;
  const captureWidthPx =
    request.captureWidthPx && request.captureWidthPx > 0
      ? request.captureWidthPx
      : 0;
  // Lay out at the template's design width, then scale to the printable width.
  const rootSizing = captureWidthPx
    ? `width: ${captureWidthPx}px; zoom: ${(contentWidthPx / captureWidthPx).toFixed(5)};`
    : 'width: 100%;';

  // Running header / footer are CSS page-margin boxes: native text on every page.
  const headerBox = headerLines.length
    ? `@top-center {
        content: ${headerLines.map(cssString).join(' "\\A" ')};
        white-space: pre;
        text-align: center;
        vertical-align: bottom;
        font-family: ${fontStack};
        font-weight: 600;
        font-size: 18px;
        line-height: 1.25;
        color: #000;
        padding-bottom: 1.5mm;
        margin-bottom: 2.5mm;
        ${request.header?.drawRule === false ? '' : 'border-bottom: 1.5px solid #000;'}
      }`
    : '';
  const footerBox = showPageNumbers
    ? `@bottom-center {
        content: "Page " counter(page) " of " counter(pages);
        text-align: center;
        vertical-align: middle;
        font-family: ${fontStack};
        font-size: 10pt;
        color: #505050;
      }`
    : '';

  const letterheadCss = background
    ? `.pdf-letterhead {
        position: ${firstPageOnly ? 'absolute' : 'fixed'};
        top: -${topMargin}mm;
        left: -${margins.left}mm;
        width: ${paper.widthMm}mm;
        height: ${paper.heightMm}mm;
        max-width: none;
        object-fit: fill;
        z-index: -1;
      }`
    : '';

  return `<!DOCTYPE html>
<html class="pdf-export" lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(request.documentInfo?.title ?? request.fileName ?? 'eOffice PDF')}</title>
  <style>
    ${fontCss}
    ${request.css ?? ''}
    ${printCss(fontStack)}
    ${request.typeface === 'letter' ? LETTER_PAGE_BREAK_CSS : ''}
    @page {
      size: ${paper.widthMm}mm ${paper.heightMm}mm;
      margin: ${topMargin}mm ${margins.right}mm ${bottomMargin}mm ${margins.left}mm;
      ${headerBox}
      ${footerBox}
    }
    .pdf-export-root { ${rootSizing} box-sizing: border-box; }
    ${letterheadCss}
  </style>
</head>
<body class="pdf-export">
  ${background ? `<img class="pdf-letterhead" src="${background}" alt="" />` : ''}
  ${firstPageSpacerMm > 0 ? `<div style="height:${firstPageSpacerMm}mm"></div>` : ''}
  <div class="pdf-document pdf-export-root">${sanitized}</div>
</body>
</html>`;
}
