// @pdf-lib/fontkit's UMD build still expects regeneratorRuntime for complex scripts.
import 'regenerator-runtime/runtime';
import fontkit from '@pdf-lib/fontkit';
import {
  PDFDocument,
  PDFName,
  PDFString,
  pushGraphicsState,
  popGraphicsState,
  beginText,
  endText,
  setFontAndSize,
  setTextMatrix,
  setTextRenderingMode,
  showText,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib';

import { findPdfLinkSpans } from '@/lib/pdf/link-spans';

export type SelectablePageSlice = {
  /** Inclusive canvas-Y start of the image slice for this page. */
  canvasStartY: number;
  /** Exclusive canvas-Y end of the image slice for this page. */
  canvasEndY: number;
  /** PDF Y (from page top, mm) where the content image starts. */
  contentTopMm: number;
};

export type SelectableHeaderLayout = {
  lines: string[];
  /** PDF Y from page top (mm) where the header image is drawn. */
  topMm: number;
  /** Reserved header band height (mm). */
  heightMm: number;
  /** Drawn header image height (mm). */
  imageHeightMm: number;
};

export type SelectableTextMetrics = {
  canvasWidth: number;
  canvasHeight: number;
  contentWidthMm: number;
  pageWidthMm: number;
  pageHeightMm: number;
  marginMm: number;
  pageSlices: SelectablePageSlice[];
  header?: SelectableHeaderLayout;
  /** Capture-root CSS width used to map X. */
  rootWidthPx: number;
  /** Capture-root CSS height used to map Y → canvas. */
  rootHeightPx: number;
};

/** DOM layout for the text layer. Width and height are measured from `root`. */
export type SelectableTextLayout = Omit<
  SelectableTextMetrics,
  'rootWidthPx' | 'rootHeightPx'
> & {
  root: HTMLElement;
};

export type SelectableLineBox = {
  text: string;
  /** CSS px relative to capture root. */
  left: number;
  top: number;
  width: number;
  height: number;
};

/**
 * The query string keeps this request off the service worker's `.ttf$` route.
 * That stale-while-revalidate cache can hold an old login page under the bare URL.
 */
const FONT_URL = '/fonts/NotoSansDevanagari-Regular.ttf?v=2';

let cachedFontBytes: ArrayBuffer | null = null;

/** The PDF text-layer font could not be loaded as a real font file. */
export class PdfFontLoadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PdfFontLoadError';
  }
}

/** True for TrueType, OpenType (CFF), and TrueType collection signatures. */
export function isFontFileBytes(bytes: ArrayBuffer): boolean {
  if (bytes.byteLength < 4) return false;
  const head = new Uint8Array(bytes, 0, 4);
  const tag = String.fromCharCode(head[0]!, head[1]!, head[2]!, head[3]!);
  const isTrueType =
    head[0] === 0x00 && head[1] === 0x01 && head[2] === 0x00 && head[3] === 0x00;
  return isTrueType || tag === 'true' || tag === 'OTTO' || tag === 'ttcf';
}

/** Load the selectable-text TTF once per session (browser fetch). */
export async function loadSelectablePdfFontBytes(
  fetchImpl: typeof fetch = fetch,
): Promise<ArrayBuffer> {
  if (cachedFontBytes) return cachedFontBytes.slice(0);

  let res: Response;
  try {
    // A redirect here means auth or routing intercepted the font.
    res = await fetchImpl(FONT_URL, { redirect: 'error', cache: 'no-cache' });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new PdfFontLoadError(`Could not download PDF font ${FONT_URL}: ${reason}`);
  }
  if (!res.ok) {
    throw new PdfFontLoadError(
      `Could not download PDF font ${FONT_URL} (HTTP ${res.status})`,
    );
  }

  const bytes = await res.arrayBuffer();
  if (!isFontFileBytes(bytes)) {
    const type = res.headers.get('content-type') ?? 'unknown type';
    throw new PdfFontLoadError(
      `PDF font ${FONT_URL} returned ${type} instead of a font file`,
    );
  }

  cachedFontBytes = bytes;
  return cachedFontBytes.slice(0);
}

/** Test helper: clear the in-memory font cache. */
export function clearSelectablePdfFontCache(): void {
  cachedFontBytes = null;
}

/** Strip emoji / variation selectors the Devanagari TTF cannot encode. */
export function sanitizePdfText(text: string): string {
  return text
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\uFE0F/g, '')
    .replace(/\u200D/g, '');
}

export function collectTextLineBoxes(root: HTMLElement): SelectableLineBox[] {
  const rootRect = root.getBoundingClientRect();
  const boxes: SelectableLineBox[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node: Node | null = walker.nextNode();

  while (node) {
    const parent = node.parentElement;
    if (
      parent &&
      (parent.tagName === 'STYLE' ||
        parent.tagName === 'SCRIPT' ||
        parent.tagName === 'NOSCRIPT')
    ) {
      node = walker.nextNode();
      continue;
    }

    const textNode = node as Text;
    const full = textNode.textContent ?? '';
    if (!full.trim()) {
      node = walker.nextNode();
      continue;
    }

    let lineStart = 0;
    let currentTop: number | null = null;
    let lineLeft = 0;
    let lineRight = 0;
    let lineTop = 0;
    let lineBottom = 0;

    const flush = (end: number) => {
      if (currentTop === null || end <= lineStart) return;
      const slice = full.slice(lineStart, end);
      if (!slice.trim()) {
        currentTop = null;
        return;
      }
      boxes.push({
        text: slice,
        left: lineLeft - rootRect.left,
        top: lineTop - rootRect.top,
        width: Math.max(1, lineRight - lineLeft),
        height: Math.max(1, lineBottom - lineTop),
      });
      currentTop = null;
    };

    const range = document.createRange();
    for (let i = 0; i < full.length; i += 1) {
      const ch = full[i]!;
      if (ch === '\n') {
        flush(i);
        lineStart = i + 1;
        continue;
      }

      range.setStart(textNode, i);
      range.setEnd(textNode, i + 1);
      const rect = range.getClientRects()[0];
      if (!rect || (rect.width === 0 && rect.height === 0)) {
        continue;
      }

      if (currentTop === null) {
        currentTop = rect.top;
        lineStart = i;
        lineLeft = rect.left;
        lineRight = rect.right;
        lineTop = rect.top;
        lineBottom = rect.bottom;
      } else if (Math.abs(rect.top - currentTop) > 2) {
        flush(i);
        currentTop = rect.top;
        lineStart = i;
        lineLeft = rect.left;
        lineRight = rect.right;
        lineTop = rect.top;
        lineBottom = rect.bottom;
      } else {
        lineLeft = Math.min(lineLeft, rect.left);
        lineRight = Math.max(lineRight, rect.right);
        lineTop = Math.min(lineTop, rect.top);
        lineBottom = Math.max(lineBottom, rect.bottom);
      }
    }
    flush(full.length);

    node = walker.nextNode();
  }

  return boxes;
}

function cssPxPerMm(rootWidthPx: number, contentWidthMm: number): number {
  return Math.max(1, rootWidthPx) / contentWidthMm;
}

function canvasYFromCssY(
  cssY: number,
  canvasHeight: number,
  rootHeightPx: number,
): number {
  const scaleY = rootHeightPx > 0 ? canvasHeight / rootHeightPx : 1;
  return cssY * scaleY;
}

function findPageIndex(
  canvasY: number,
  slices: SelectablePageSlice[],
): number {
  for (let i = 0; i < slices.length; i += 1) {
    const slice = slices[i]!;
    if (canvasY >= slice.canvasStartY && canvasY < slice.canvasEndY) {
      return i;
    }
  }
  if (canvasY < (slices[0]?.canvasStartY ?? 0)) return 0;
  return Math.max(0, slices.length - 1);
}

/** Register `font` on the page and return its Resources /Font key (e.g. F1). */
function pageFontKey(page: PDFPage, font: PDFFont): PDFName {
  page.setFont(font);
  const key = (page as unknown as { fontKey?: PDFName }).fontKey;
  if (!key) {
    throw new Error('Failed to register PDF font on page');
  }
  return key;
}

function drawInvisibleScaledText(
  page: PDFPage,
  font: PDFFont,
  text: string,
  xPt: number,
  yPt: number,
  fontSizePt: number,
  targetWidthPt: number,
): void {
  const safe = sanitizePdfText(text);
  if (!safe.trim()) return;

  let encoded;
  try {
    encoded = font.encodeText(safe);
  } catch {
    // Drop runs the embedded font cannot encode.
    return;
  }

  const naturalWidth = font.widthOfTextAtSize(safe, fontSizePt);
  if (naturalWidth <= 0) return;
  const scaleX = Math.max(0.05, Math.min(4, targetWidthPt / naturalWidth));
  const fontKey = pageFontKey(page, font);

  // Font size 1 + Tm scale embeds size/stretch (standard OCR text-layer pattern).
  page.pushOperators(
    pushGraphicsState(),
    beginText(),
    setTextRenderingMode(3),
    setFontAndSize(fontKey, 1),
    setTextMatrix(scaleX * fontSizePt, 0, 0, fontSizePt, xPt, yPt),
    showText(encoded),
    endText(),
    popGraphicsState(),
  );
}

function addUriLink(
  pdfDoc: PDFDocument,
  page: PDFPage,
  href: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): void {
  const annot = pdfDoc.context.register(
    pdfDoc.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [x1, y1, x2, y2],
      Border: [0, 0, 0],
      A: {
        Type: 'Action',
        S: 'URI',
        URI: PDFString.of(href),
      },
    }),
  );
  page.node.addAnnot(annot);
}

function stampHeaderLines(
  page: PDFPage,
  font: PDFFont,
  metrics: SelectableTextMetrics,
  header: SelectableHeaderLayout,
): void {
  const lines = header.lines.filter((line) => line.trim().length > 0);
  if (lines.length === 0) return;

  const bandMm = Math.max(header.imageHeightMm, header.heightMm, 1);
  const lineHeightMm = bandMm / lines.length;
  // Header DOM uses ~18px → ~4.76mm at 96dpi.
  const fontSizeMm = Math.min(5.5, lineHeightMm * 0.72);
  const fontSizePt = (fontSizeMm / 25.4) * 72;

  for (let i = 0; i < lines.length; i += 1) {
    const text = sanitizePdfText(lines[i]!);
    if (!text.trim()) continue;
    const widthMm = (font.widthOfTextAtSize(text, fontSizePt) / 72) * 25.4;
    const xMm =
      metrics.marginMm + Math.max(0, (metrics.contentWidthMm - widthMm) / 2);
    const topOfLineMm = header.topMm + i * lineHeightMm;
    const baselineFromTopMm = topOfLineMm + lineHeightMm * 0.78;
    const xPt = (xMm / 25.4) * 72;
    const yPt = ((metrics.pageHeightMm - baselineFromTopMm) / 25.4) * 72;
    const targetWidthPt = (Math.max(widthMm, 1) / 25.4) * 72;
    drawInvisibleScaledText(
      page,
      font,
      text,
      xPt,
      yPt,
      fontSizePt,
      targetWidthPt,
    );
  }
}

/**
 * Stamp precomputed line boxes (no DOM). Used by unit tests and the DOM wrapper.
 */
export async function stampSelectableLineBoxes(
  pdfBytes: Uint8Array,
  metrics: SelectableTextMetrics,
  fontBytes: ArrayBuffer,
  lineBoxes: SelectableLineBox[],
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes);
  pdfDoc.registerFontkit(fontkit);
  const font = await pdfDoc.embedFont(fontBytes, { subset: true });

  const pages = pdfDoc.getPages();
  const pxPerMm = metrics.canvasWidth / metrics.contentWidthMm;
  const cssPerMm = cssPxPerMm(metrics.rootWidthPx, metrics.contentWidthMm);

  if (metrics.header) {
    for (const page of pages) {
      stampHeaderLines(page, font, metrics, metrics.header);
    }
  }

  for (const box of lineBoxes) {
    const text = box.text;
    if (!sanitizePdfText(text).trim()) continue;

    const canvasTop = canvasYFromCssY(
      box.top,
      metrics.canvasHeight,
      metrics.rootHeightPx,
    );
    const canvasBottom = canvasYFromCssY(
      box.top + box.height,
      metrics.canvasHeight,
      metrics.rootHeightPx,
    );
    const pageIndex = findPageIndex(canvasTop + 0.5, metrics.pageSlices);
    const slice = metrics.pageSlices[pageIndex];
    const page = pages[pageIndex];
    if (!slice || !page) continue;

    if (canvasTop >= slice.canvasEndY - 0.5) continue;
    if (canvasBottom <= slice.canvasStartY + 0.5) continue;

    const yInSlicePx = canvasTop - slice.canvasStartY;
    const leftMm = metrics.marginMm + box.left / cssPerMm;
    const widthMm = box.width / cssPerMm;
    const heightMm = Math.max(1.5, box.height / cssPerMm);
    const topFromContentMm = yInSlicePx / pxPerMm;
    const baselineFromTopMm =
      slice.contentTopMm + topFromContentMm + heightMm * 0.78;

    const xPt = (leftMm / 25.4) * 72;
    const yPt = ((metrics.pageHeightMm - baselineFromTopMm) / 25.4) * 72;
    const fontSizePt = Math.max(4, ((heightMm * 0.85) / 25.4) * 72);
    const targetWidthPt = (widthMm / 25.4) * 72;

    drawInvisibleScaledText(
      page,
      font,
      text,
      xPt,
      yPt,
      fontSizePt,
      targetWidthPt,
    );

    const links = findPdfLinkSpans(text);
    for (const link of links) {
      const ratioStart = link.start / Math.max(1, text.length);
      const ratioEnd = link.end / Math.max(1, text.length);
      const linkLeftMm = leftMm + widthMm * ratioStart;
      const linkRightMm = leftMm + widthMm * ratioEnd;
      const linkTopMm = slice.contentTopMm + topFromContentMm;
      const linkBottomMm = linkTopMm + heightMm;

      const x1 = (linkLeftMm / 25.4) * 72;
      const x2 = (linkRightMm / 25.4) * 72;
      const y1 = ((metrics.pageHeightMm - linkBottomMm) / 25.4) * 72;
      const y2 = ((metrics.pageHeightMm - linkTopMm) / 25.4) * 72;
      addUriLink(pdfDoc, page, link.href, x1, y1, x2, y2);
    }
  }

  return pdfDoc.save({ useObjectStreams: false });
}

/**
 * Overlay an invisible Unicode text layer + URI/tel link annotations onto an
 * image-based PDF produced by html2canvas + jsPDF.
 */
export async function stampSelectableTextLayer(
  pdfBytes: Uint8Array,
  layout: SelectableTextLayout,
  fontBytes: ArrayBuffer,
): Promise<Uint8Array> {
  const rootWidthPx = Math.max(
    1,
    layout.root.getBoundingClientRect().width,
    layout.root.scrollWidth,
  );
  const rootHeightPx = Math.max(
    1,
    layout.root.scrollHeight,
    layout.root.getBoundingClientRect().height,
  );

  return stampSelectableLineBoxes(
    pdfBytes,
    {
      canvasWidth: layout.canvasWidth,
      canvasHeight: layout.canvasHeight,
      contentWidthMm: layout.contentWidthMm,
      pageWidthMm: layout.pageWidthMm,
      pageHeightMm: layout.pageHeightMm,
      marginMm: layout.marginMm,
      pageSlices: layout.pageSlices,
      header: layout.header,
      rootWidthPx,
      rootHeightPx,
    },
    fontBytes,
    collectTextLineBoxes(layout.root),
  );
}
