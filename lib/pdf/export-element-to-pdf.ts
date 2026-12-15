import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

import {
  getLetterPageContentHeightCssPx,
  getLetterPaperContentWidthPx,
  type LetterPaperSize,
} from '@/lib/letters/paper-size';
import {
  computePageStartOffsetsPx,
  getAvoidSplitRangesPx,
  getContentBreakpointsPx,
  getLineRangesPx,
  paginateLetterContentRoot,
  paginateProgrammeTableCanvasPx,
  snapCanvasCutToBlankRow,
} from '@/lib/pdf/page-breaks';
import {
  loadSelectablePdfFontBytes,
  stampSelectableTextLayer,
  type SelectablePageSlice,
} from '@/lib/pdf/selectable-text';

type PdfPageFormat = LetterPaperSize;

/** Printable content width for A4 portrait with 15mm side margins at 96dpi. */
export const A4_PORTRAIT_CONTENT_WIDTH_PX = getLetterPaperContentWidthPx('a4');

/** PDF Info dictionary fields shown in reader Document Properties. */
export type PdfDocumentInfo = {
  title?: string;
  subject?: string;
  author?: string;
  keywords?: string;
  creator?: string;
  /**
   * Overrides jsPDF's hardcoded Producer (e.g. "jsPDF 4.2.1").
   * Applied by rewriting the finished PDF bytes.
   */
  producer?: string;
};

function escapePdfLiteralString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/**
 * jsPDF hardcodes `/Producer (jsPDF <version>)` with no public override.
 * Replace it and bump classic xref / startxref offsets that follow the Info dict.
 */
export function rewritePdfProducer(
  pdfBinaryString: string,
  producer: string,
): string {
  const trimmed = producer.trim();
  if (!trimmed) return pdfBinaryString;

  const producerRe = /\/Producer \((?:\\.|[^\\)])*\)/;
  const match = producerRe.exec(pdfBinaryString);
  if (!match || match.index === undefined) return pdfBinaryString;

  const replacement = `/Producer (${escapePdfLiteralString(trimmed)})`;
  const delta = replacement.length - match[0].length;
  const changeAt = match.index;
  let next =
    pdfBinaryString.slice(0, changeAt) +
    replacement +
    pdfBinaryString.slice(changeAt + match[0].length);

  if (delta === 0) return next;

  const xrefHeaderRe = /\nxref\n0 (\d+)\n/;
  const xrefHeader = xrefHeaderRe.exec(next);
  if (!xrefHeader || xrefHeader.index === undefined) return next;

  const objectCount = Number(xrefHeader[1]);
  const entriesStart = xrefHeader.index + xrefHeader[0].length;
  const trailerIdx = next.indexOf('\ntrailer\n', entriesStart);
  if (trailerIdx < 0) return next;

  const entriesBlock = next.slice(entriesStart, trailerIdx);
  const entryLines = entriesBlock.split('\n');
  if (entryLines.length < objectCount) return next;

  const patchedEntries = entryLines.map((line, index) => {
    // Object 0 is the free entry; leave it alone.
    if (index === 0) return line;
    const entryMatch = /^(\d{10}) (\d{5}) ([nf]) ?$/.exec(line);
    if (!entryMatch) return line;
    const offset = Number(entryMatch[1]);
    if (offset < changeAt) return line;
    const nextOffset = String(offset + delta).padStart(10, '0');
    return `${nextOffset} ${entryMatch[2]} ${entryMatch[3]} `;
  });

  next =
    next.slice(0, entriesStart) +
    patchedEntries.join('\n') +
    next.slice(trailerIdx);

  next = next.replace(
    /(startxref\n)(\d+)(\n%%EOF)\s*$/,
    (_full, prefix: string, offsetText: string, suffix: string) => {
      const offset = Number(offsetText);
      // startxref points at the xref table, which sits after Info/Catalog.
      const nextOffset = offset >= changeAt ? offset + delta : offset;
      return `${prefix}${nextOffset}${suffix}`;
    },
  );

  return next;
}

function pdfBinaryStringToBlob(pdfBinaryString: string): Blob {
  const len = pdfBinaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = pdfBinaryString.charCodeAt(i) & 0xff;
  }
  return new Blob([bytes], { type: 'application/pdf' });
}

function downloadPdfBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export type ExportElementToPdfOptions = {
  element: HTMLElement;
  fileName: string;
  format?: PdfPageFormat;
  orientation?: 'portrait' | 'landscape';
  marginMm?: number;
  /**
   * Render capture at a fixed CSS width (off-screen) so PDF layout is identical
   * across mobile and desktop viewports.
   */
  captureWidthPx?: number;
  header?: {
    lines: string[];
    /** Space reserved for header content (inside margins). */
    heightMm?: number;
    /** Draw a horizontal rule below header. */
    drawRule?: boolean;
  };
  footer?: {
    /** Space reserved for footer content (inside margins). */
    heightMm?: number;
    /** If true, render \"Page X of Y\" centered. */
    showPageNumbers?: boolean;
  };
  /**
   * Canvas scale factor. Higher = sharper text but more memory.
   * If omitted, defaults to 2, clamped for extremely tall content.
   */
  scale?: number;
  /** Draw a rectangular border on each PDF page (independent of html2canvas). */
  pageBorder?: {
    /** Line width in mm. Default 0.6 */
    widthMm?: number;
    /** Inset from page edges in mm. Defaults to marginMm. */
    insetMm?: number;
  };
  /**
   * Draw a horizontal rule at the top of continuation pages (page 2+).
   * Useful for multi-page tables; off by default for prose documents like letters.
   */
  drawContinuationRule?: boolean;
  /**
   * Reserves `headerHeightMm` at the top of the first page (letterhead clearance).
   * Optionally draws a full-page stationery image underneath.
   * When `firstPageOnly` is true (default), page 2+ use normal margins only.
   */
  pageBackground?: {
    /** Full-page background image URL. Omit to keep only header clearance. */
    imageUrl?: string;
    /** Top inset reserved for letterhead header on the first page (mm). */
    headerHeightMm: number;
    /**
     * When true (default), letterhead image and clearance apply only on page 1;
     * continuation pages use normal top margin.
     */
    firstPageOnly?: boolean;
  };
  /**
   * `download` (default) saves the file; `blob` returns a Blob for print/preview
   * without triggering a download.
   */
  destination?: 'download' | 'blob';
  /** Optional PDF Document Information (Title, Author, Subject, …). */
  documentInfo?: PdfDocumentInfo;
  /**
   * When true, stamp an invisible Unicode text layer (+ URL/tel link
   * annotations) on top of the canvas pages so readers can select/copy text.
   * Used by Daily Programme export; letters/SIR stay image-only.
   */
  selectableText?: boolean;
  /**
   * Called when the selectable text layer fails. The image-only PDF is still
   * returned or downloaded.
   */
  onSelectableTextError?: (error: unknown) => void;
};

async function loadImageAsDataUrl(
  url: string,
): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG' }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, img.naturalWidth);
        canvas.height = Math.max(1, img.naturalHeight);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas rendering not supported'));
          return;
        }
        ctx.drawImage(img, 0, 0);
        const isJpeg = /\.jpe?g(\?|$)/i.test(url) || url.startsWith('data:image/jpeg');
        const format = isJpeg ? 'JPEG' : 'PNG';
        resolve({
          dataUrl: canvas.toDataURL(isJpeg ? 'image/jpeg' : 'image/png', 0.92),
          format,
        });
      } catch (error) {
        reject(error);
      }
    };
    img.onerror = () => reject(new Error('Failed to load page background image'));
    img.src = url.startsWith('/') ? new URL(url, window.location.origin).href : url;
  });
}

function clampScale(scale: number, element: HTMLElement): number {
  const safe = Number.isFinite(scale) ? scale : 2;
  const rect = element.getBoundingClientRect();
  const approxPixels = Math.max(1, Math.floor(rect.width * rect.height));
  // Heuristic: if content is huge, reduce scale to avoid OOM in the browser.
  if (approxPixels > 6_000_000) return Math.min(1.5, safe);
  if (approxPixels > 12_000_000) return Math.min(1.25, safe);
  return Math.max(1, Math.min(3, safe));
}

async function waitForFontsReady(): Promise<void> {
  // Safari/webfonts: html2canvas can snapshot before fonts are ready, causing fallback fonts
  // (which can look condensed/squeezed). Waiting improves consistency.
  const fonts = (document as unknown as { fonts?: { ready?: Promise<unknown> } }).fonts;
  try {
    await fonts?.ready;
  } catch {
    // Non-fatal
  }
}

const PDF_FONT_FAMILY =
  '"Noto Sans Devanagari","Nirmala UI","Mangal",system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';

function prepareCaptureElement(
  source: HTMLElement,
  captureWidthPx?: number,
  options?: { transparentBackground?: boolean; paddingPx?: number },
): { element: HTMLElement; cleanup: () => void } {
  if (!captureWidthPx) {
    return { element: source, cleanup: () => {} };
  }

  const transparent = Boolean(options?.transparentBackground);
  const paddingPx = options?.paddingPx ?? 24;
  const sourceFontSize = source.style.fontSize || '15px';
  const sourceLineHeight = source.style.lineHeight || '1.75';
  const sourceFontFamily = source.style.fontFamily || PDF_FONT_FAMILY;

  const host = document.createElement('div');
  host.setAttribute('data-pdf-capture', 'true');
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.width = `${captureWidthPx}px`;
  host.style.background = transparent ? 'transparent' : '#ffffff';
  host.style.color = '#000000';
  host.style.boxSizing = 'border-box';
  host.style.fontFamily = sourceFontFamily;

  const clone = source.cloneNode(true) as HTMLElement;
  // Keep class names (e.g. letter-content) so pagination selectors / template
  // CSS match the live preview measure host.
  clone.style.width = '100%';
  clone.style.maxWidth = '100%';
  clone.style.boxSizing = 'border-box';
  clone.style.boxShadow = 'none';
  clone.style.borderRadius = '0';
  clone.style.background = transparent ? 'transparent' : '#ffffff';
  clone.style.backgroundImage = 'none';
  clone.style.color = '#000000';
  // When letterhead clearance is applied by jsPDF (paddingPx=0), still keep a
  // few px of bottom padding so html2canvas does not clip glyph descenders.
  clone.style.padding =
    paddingPx === 0 ? '0 0 6px 0' : `${paddingPx}px`;
  clone.style.fontSize = sourceFontSize;
  clone.style.lineHeight = sourceLineHeight;
  clone.style.fontFamily = sourceFontFamily;

  const pre = clone.querySelector('pre');
  if (pre instanceof HTMLElement) {
    pre.style.margin = '0';
    pre.style.whiteSpace = 'pre-wrap';
    pre.style.fontSize = sourceFontSize;
    pre.style.lineHeight = sourceLineHeight;
    pre.style.fontFamily = sourceFontFamily;
    pre.style.color = '#000000';
  }

  host.appendChild(clone);
  document.body.appendChild(host);

  return {
    element: host,
    cleanup: () => host.remove(),
  };
}

export async function exportElementToPdf(
  options: ExportElementToPdfOptions & { destination: 'blob' },
): Promise<Blob>;
export async function exportElementToPdf(
  options: ExportElementToPdfOptions & { destination?: 'download' },
): Promise<void>;
export async function exportElementToPdf(
  options: ExportElementToPdfOptions,
): Promise<Blob | void> {
  const {
    element,
    fileName,
    format = 'a4',
    orientation = 'portrait',
    marginMm: rawMarginMm = 10,
    header,
    footer,
    scale: rawScale = 2,
    captureWidthPx,
    drawContinuationRule = false,
    pageBackground,
    destination = 'download',
    documentInfo,
    selectableText = false,
    onSelectableTextError,
  } = options;

  const marginMm = Math.max(0, Math.min(25, rawMarginMm));
  const pageBackgroundHeaderMm = pageBackground
    ? Math.max(0, Math.min(120, pageBackground.headerHeightMm))
    : 0;
  const letterheadFirstPageOnly = pageBackground?.firstPageOnly !== false;
  const { element: captureElement, cleanup: cleanupCapture } = prepareCaptureElement(
    element,
    captureWidthPx,
    {
      transparentBackground: Boolean(pageBackground?.imageUrl),
      paddingPx: pageBackground ? 0 : undefined,
    },
  );
  const scale = clampScale(rawScale, captureElement);

  const root = document.documentElement;
  const body = document.body;
  root.classList.add('pdf-export');
  body.classList.add('pdf-export');

  try {
    await waitForFontsReady();

    const hasHeader = Boolean(header?.lines?.length);
    const hasFooter = Boolean(footer?.showPageNumbers);
    const headerHeightMmRequested = hasHeader ? Math.max(0, Math.min(50, header?.heightMm ?? 18)) : 0;
    const footerHeightMm = hasFooter ? Math.max(0, Math.min(30, footer?.heightMm ?? 12)) : 0;

    const doc = new jsPDF({
      orientation,
      unit: 'mm',
      format,
      compress: true,
    });

    if (documentInfo) {
      doc.setProperties({
        title: documentInfo.title,
        subject: documentInfo.subject,
        author: documentInfo.author,
        keywords: documentInfo.keywords,
        creator: documentInfo.creator,
      });
    }

    const pageWidthMm = doc.internal.pageSize.getWidth();
    const pageHeightMm = doc.internal.pageSize.getHeight();
    const contentWidthMm = Math.max(1, pageWidthMm - marginMm * 2);

    let pageBackgroundImage: { dataUrl: string; format: 'PNG' | 'JPEG' } | null = null;
    if (pageBackground?.imageUrl) {
      pageBackgroundImage = await loadImageAsDataUrl(pageBackground.imageUrl);
    }

    // Build a header image via DOM -> canvas so Marathi renders correctly
    // (jsPDF built-in fonts often don't include Devanagari glyphs).
    let headerImageData: string | null = null;
    let headerHeightMm = headerHeightMmRequested;
    let headerImageHeightMm = headerHeightMmRequested;
    if (header?.lines?.length && headerHeightMmRequested > 0) {
      const headerHost = document.createElement('div');
      headerHost.style.position = 'fixed';
      headerHost.style.left = '-10000px';
      headerHost.style.top = '0';
      headerHost.style.width = `${Math.ceil(captureElement.scrollWidth)}px`;
      headerHost.style.background = '#ffffff';
      headerHost.style.color = '#000000';
      // Extra bottom padding prevents html2canvas from clipping Devanagari glyph descenders
      // (observed in Safari where header date line can get cut).
      headerHost.style.padding = '12px 24px 10px 24px';
      headerHost.style.fontFamily =
        '"Noto Sans Devanagari","Nirmala UI","Mangal",system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';

      const headerInner = document.createElement('div');
      headerInner.style.display = 'flex';
      headerInner.style.flexDirection = 'column';
      headerInner.style.alignItems = 'center';
      headerInner.style.gap = '4px';

      for (const line of header.lines.slice(0, 3)) {
        const p = document.createElement('div');
        p.textContent = line;
        p.style.fontWeight = '600';
        p.style.fontSize = '18px';
        p.style.lineHeight = '1.25';
        p.style.textAlign = 'center';
        p.style.fontFamily = 'inherit';
        headerInner.appendChild(p);
      }

      headerHost.appendChild(headerInner);

      document.body.appendChild(headerHost);
      try {
        await waitForFontsReady();
        const headerCanvas = await html2canvas(headerHost, {
          backgroundColor: '#ffffff',
          scale,
          useCORS: true,
          logging: false,
          windowWidth: Math.ceil(headerHost.scrollWidth),
          windowHeight: Math.ceil(headerHost.scrollHeight),
          scrollX: 0,
          scrollY: -window.scrollY,
        });
        headerImageData = headerCanvas.toDataURL('image/png');
        // Natural image height at our PDF draw width (avoid squeezing by stretching).
        headerImageHeightMm =
          (headerCanvas.height / Math.max(1, headerCanvas.width)) * contentWidthMm;
        // Reserve enough space (can be > image height) without stretching the image.
        headerHeightMm = Math.max(headerHeightMmRequested, Math.min(50, headerImageHeightMm));
      } finally {
        headerHost.remove();
      }
    }

    const topInsetMm =
      pageBackgroundHeaderMm > 0 ? pageBackgroundHeaderMm : marginMm;
    const continuationTopInsetMm =
      letterheadFirstPageOnly && pageBackgroundHeaderMm > 0
        ? marginMm
        : topInsetMm;

    // Render DOM -> canvas
    await waitForFontsReady();
    const canvas = await html2canvas(captureElement, {
      backgroundColor: pageBackgroundImage ? null : '#ffffff',
      scale,
      useCORS: true,
      logging: false,
      // Ensure we capture the full element, not just the viewport.
      windowWidth: Math.ceil(captureElement.scrollWidth),
      windowHeight: Math.ceil(captureElement.scrollHeight),
      scrollX: 0,
      scrollY: 0,
      onclone: (_doc, cloned) => {
        let node: HTMLElement | null = cloned;
        while (node) {
          node.style.overflow = 'visible';
          node.style.maxHeight = 'none';
          node = node.parentElement;
        }
      },
    });

    // Convert pixels -> mm at the chosen width.
    const pxPerMm = canvas.width / contentWidthMm;

    // Break on text-line / table-row bottoms so glyphs are never sliced mid-line.
    // Prefer height scale for Y — width/height canvas ratios can differ slightly.
    const domToCanvasScaleY =
      captureElement.scrollHeight > 0
        ? canvas.height / captureElement.scrollHeight
        : scale;
    // Paginate in the same CSS-px page heights as LetterPreview (WYSIWYG).
    const contentRoot =
      (captureElement.querySelector('.letter-content') as HTMLElement | null) ??
      captureElement;
    // Letters use letterhead insets only. Daily-programme (and similar) draws a
    // jsPDF header + footer on every page — those must be subtracted or slices
    // overflow into "Page X of Y" and cut table rows at the page edge.
    const letterFirstPx = getLetterPageContentHeightCssPx(
      format,
      pageBackgroundHeaderMm > 0,
      pageBackgroundHeaderMm,
    );
    const letterNextPx = getLetterPageContentHeightCssPx(format, false, 0);
    const bottomReserveMm = hasFooter ? footerHeightMm : marginMm;
    const firstAvailableMm = Math.max(
      1,
      pageHeightMm - topInsetMm - headerHeightMm - bottomReserveMm,
    );
    const nextAvailableMm = Math.max(
      1,
      pageHeightMm -
        continuationTopInsetMm -
        headerHeightMm -
        bottomReserveMm,
    );
    const useChromeInsets = hasHeader || hasFooter;
    const cssWidthPx = Math.max(
      1,
      contentRoot.getBoundingClientRect().width,
      contentRoot.scrollWidth,
    );
    // Page budget in canvas-Y px: CSS mm mapping (element width → contentWidthMm)
    // times the html2canvas Y scale. Using canvas.width here under-fills the page
    // when the capture's Y scale is larger than its X scale.
    const cssPxPerMm = cssWidthPx / contentWidthMm;
    const firstPageCanvasPx = firstAvailableMm * cssPxPerMm * domToCanvasScaleY;
    const nextPageCanvasPx = nextAvailableMm * cssPxPerMm * domToCanvasScaleY;
    const isProgrammeTable = Boolean(
      contentRoot.classList.contains('pdf-daily-programme') ||
        contentRoot.querySelector('.pdf-day-block'),
    );
    const canvasAvoidRangesPx = getAvoidSplitRangesPx(
      contentRoot,
      domToCanvasScaleY,
    );
    const canvasLineRangesPx = getLineRangesPx(contentRoot, domToCanvasScaleY);
    const pageStartsCanvasPx = isProgrammeTable
      ? paginateProgrammeTableCanvasPx({
          root: contentRoot,
          scaleY: domToCanvasScaleY,
          totalHeightPx: canvas.height,
          pageHeightPx: firstPageCanvasPx,
          subsequentPageHeightPx:
            Math.abs(nextPageCanvasPx - firstPageCanvasPx) > 0.5
              ? nextPageCanvasPx
              : undefined,
        })
      : useChromeInsets
        ? computePageStartOffsetsPx({
            totalHeightPx: canvas.height,
            pageHeightPx: firstPageCanvasPx,
            subsequentPageHeightPx:
              Math.abs(nextPageCanvasPx - firstPageCanvasPx) > 0.5
                ? nextPageCanvasPx
                : undefined,
            breakpointsPx: getContentBreakpointsPx(
              contentRoot,
              domToCanvasScaleY,
            ),
            avoidRangesPx: canvasAvoidRangesPx,
            lineRangesPx: canvasLineRangesPx,
          })
        : paginateLetterContentRoot(
            contentRoot,
            letterFirstPx,
            letterheadFirstPageOnly &&
              pageBackgroundHeaderMm > 0 &&
              Math.abs(letterNextPx - letterFirstPx) > 0.5
              ? letterNextPx
              : undefined,
          ).map((y) => y * domToCanvasScaleY);

    const sampleLine = canvasLineRangesPx[0];
    const lineWindow = sampleLine
      ? Math.max(
          12,
          Math.ceil((sampleLine.bottom - sampleLine.top) * 0.6),
        )
      : 16;

    const pageCutCanvasPx: number[] = [0];
    for (let i = 1; i < pageStartsCanvasPx.length; i++) {
      const prevCut = pageCutCanvasPx[pageCutCanvasPx.length - 1] ?? 0;
      const pageMaxSlicePx = i === 1 ? firstPageCanvasPx : nextPageCanvasPx;
      let cutEnd = Math.ceil(pageStartsCanvasPx[i]!);
      if (!isProgrammeTable) {
        cutEnd = snapCanvasCutToBlankRow({
          canvas,
          proposedCutY: cutEnd,
          minCutY: prevCut + Math.min(40, Math.floor((cutEnd - prevCut) * 0.5)),
          searchWindowPx: lineWindow,
          avoidRangesPx: canvasAvoidRangesPx,
        });
        for (const range of canvasAvoidRangesPx) {
          if (range.bottom - range.top > pageMaxSlicePx) continue;
          if (
            cutEnd > range.top + 1 &&
            cutEnd < range.bottom - 1 &&
            range.top > prevCut + 1
          ) {
            cutEnd = Math.ceil(range.top);
          }
        }
      }
      cutEnd = Math.max(prevCut + 1, Math.min(cutEnd, canvas.height));
      pageCutCanvasPx.push(cutEnd);
    }
    pageCutCanvasPx.push(canvas.height);

    let pageIndex = 0;
    // We'll estimate total pages more accurately once we apply breakpoints.
    let totalPages = Math.max(1, pageCutCanvasPx.length - 1);
    const selectablePageSlices: SelectablePageSlice[] = [];

    for (let cutIndex = 0; cutIndex < pageCutCanvasPx.length - 1; cutIndex++) {
      const renderedPx = pageCutCanvasPx[cutIndex] ?? 0;
      const cutEnd = pageCutCanvasPx[cutIndex + 1] ?? canvas.height;
      const sliceHeightPx = Math.max(
        1,
        Math.min(cutEnd - renderedPx, canvas.height - renderedPx),
      );
      if (sliceHeightPx <= 0) break;

      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = canvas.width;
      pageCanvas.height = sliceHeightPx;
      const ctx = pageCanvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas rendering not supported');
      }

      if (pageBackgroundImage) {
        ctx.clearRect(0, 0, pageCanvas.width, pageCanvas.height);
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      }

      ctx.drawImage(
        canvas,
        0,
        renderedPx,
        canvas.width,
        sliceHeightPx,
        0,
        0,
        canvas.width,
        sliceHeightPx,
      );

      // When slicing a long table across multiple pages, the next slice starts mid-table.
      // Overlay a top rule for subsequent pages so the table doesn't look borderless at the top.
      // Must be drawn AFTER drawImage so it remains visible.
      if (drawContinuationRule && pageIndex > 0) {
        ctx.strokeStyle = '#1f2937';
        ctx.lineWidth = 3;
        ctx.beginPath();
        // For a 3px stroke, align to an integer for crispness.
        ctx.moveTo(0, 3);
        ctx.lineTo(pageCanvas.width, 3);
        ctx.stroke();
      }

      const imgData = pageCanvas.toDataURL('image/png');
      const sliceHeightMm = sliceHeightPx / pxPerMm;

      if (pageIndex > 0) {
        doc.addPage();
      }

      const drawLetterhead =
        Boolean(pageBackgroundImage) &&
        (pageIndex === 0 || !letterheadFirstPageOnly);
      if (pageBackgroundImage && drawLetterhead) {
        doc.addImage(
          pageBackgroundImage.dataUrl,
          pageBackgroundImage.format,
          0,
          0,
          pageWidthMm,
          pageHeightMm,
          undefined,
          'FAST',
        );
      }

      const pageTopInsetMm =
        pageIndex === 0 || !letterheadFirstPageOnly
          ? topInsetMm
          : continuationTopInsetMm;
      const contentY = pageTopInsetMm + headerHeightMm;
      selectablePageSlices.push({
        canvasStartY: renderedPx,
        canvasEndY: renderedPx + sliceHeightPx,
        contentTopMm: contentY,
      });
      doc.addImage(
        imgData,
        'PNG',
        marginMm,
        contentY,
        contentWidthMm,
        sliceHeightMm,
        undefined,
        'FAST',
      );

      // Header (drawn above captured content)
      if (headerImageData && headerHeightMm > 0) {
        doc.addImage(
          headerImageData,
          'PNG',
          marginMm,
          topInsetMm,
          contentWidthMm,
          headerImageHeightMm,
          undefined,
          'FAST',
        );
      }

      // Header underline: draw as a real PDF line (never clipped/squeezed).
      if (headerHeightMm > 0 && header?.drawRule !== false) {
        doc.setDrawColor(0, 0, 0);
        doc.setLineWidth(0.6);
        const y = topInsetMm + headerHeightMm + 0.8;
        doc.line(marginMm, y, marginMm + contentWidthMm, y);
      }

      // Footer (page numbers)
      if (footer?.showPageNumbers) {
        // If our earlier estimate was low, bump it as we go.
        totalPages = Math.max(totalPages, pageIndex + 1);
        const footerText = `Page ${pageIndex + 1} of ${totalPages}`;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.setTextColor(80, 80, 80);
        const footerY = pageHeightMm - marginMm - 4;
        doc.text(footerText, pageWidthMm / 2, footerY, { align: 'center' });
      }

      pageIndex += 1;
    }

    let pdfBinary = doc.output() as string;
    if (documentInfo?.producer) {
      pdfBinary = rewritePdfProducer(pdfBinary, documentInfo.producer);
    }

    let blob = pdfBinaryStringToBlob(pdfBinary);

    if (selectableText && selectablePageSlices.length > 0) {
      try {
        const pdfBytes = Uint8Array.from(pdfBinary, (ch) => ch.charCodeAt(0) & 0xff);
        const fontBytes = await loadSelectablePdfFontBytes();
        const stamped = await stampSelectableTextLayer(
          pdfBytes,
          {
            root: contentRoot,
            canvasWidth: canvas.width,
            canvasHeight: canvas.height,
            contentWidthMm,
            pageWidthMm,
            pageHeightMm,
            marginMm,
            pageSlices: selectablePageSlices,
            header:
              hasHeader && headerHeightMm > 0
                ? {
                    lines: header?.lines ?? [],
                    topMm: topInsetMm,
                    heightMm: headerHeightMm,
                    imageHeightMm: headerImageHeightMm,
                  }
                : undefined,
          },
          fontBytes,
        );
        blob = new Blob([stamped], { type: 'application/pdf' });
      } catch (error) {
        console.error('Selectable PDF text layer failed; exporting image-only PDF', error);
        onSelectableTextError?.(error);
      }
    }

    if (destination === 'blob') {
      return blob;
    }

    downloadPdfBlob(blob, fileName);
  } finally {
    cleanupCapture();
    root.classList.remove('pdf-export');
    body.classList.remove('pdf-export');
  }
}

/** Print a PDF blob via a hidden iframe (no browser URL/date headers). */
export function printPdfBlob(blob: Blob): Promise<void> {
  return new Promise((resolve, reject) => {
    const pdfBlob =
      blob.type === 'application/pdf'
        ? blob
        : new Blob([blob], { type: 'application/pdf' });
    const url = URL.createObjectURL(pdfBlob);

    const iframe = document.createElement('iframe');
    iframe.setAttribute('title', 'Print letter');
    // Off-screen but real size — Chrome often ignores print() on 0×0 / display:none frames.
    iframe.style.cssText =
      'position:fixed;left:-10000px;top:0;width:1024px;height:768px;border:0;';

    let settled = false;
    let cleaned = false;

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      window.removeEventListener('focus', onWindowFocus);
      iframe.remove();
      URL.revokeObjectURL(url);
    };

    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    const onWindowFocus = () => {
      finish();
      window.setTimeout(cleanup, 1000);
    };

    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };

    const triggerPrint = () => {
      const frameWindow = iframe.contentWindow;
      if (!frameWindow) {
        fail(new Error('Failed to open print frame'));
        return;
      }
      try {
        frameWindow.addEventListener(
          'afterprint',
          () => {
            finish();
            cleanup();
          },
          { once: true },
        );
        frameWindow.focus();
        frameWindow.print();
        window.setTimeout(() => {
          if (!settled) window.addEventListener('focus', onWindowFocus);
        }, 750);
        // Resolve for callers, but keep the iframe alive for the print UI.
        window.setTimeout(() => {
          finish();
          if (!cleaned) window.setTimeout(cleanup, 120_000);
        }, 3000);
      } catch (error) {
        fail(error instanceof Error ? error : new Error('Print failed'));
      }
    };

    iframe.onload = () => {
      // Chrome PDF viewer needs time after onload before print() works.
      window.setTimeout(triggerPrint, 750);
    };

    iframe.onerror = () => {
      fail(new Error('Failed to load PDF for print'));
    };

    document.body.appendChild(iframe);
    iframe.src = url;
  });
}

