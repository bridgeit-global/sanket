import {
  getLetterPaperContentWidthPx,
  type LetterPaperSize,
} from '@/lib/letters/paper-size';
import type {
  PdfDocumentInfo,
  PdfExpectedField,
  PdfExportRequest,
  PdfMarginMm,
  PdfTypeface,
  PdfValidationIssue,
} from '@/lib/pdf/engine/types';

export type { PdfDocumentInfo, PdfExpectedField, PdfValidationIssue };

type PdfPageFormat = LetterPaperSize;

/** Printable content width for A4 portrait with 15mm side margins at 96dpi. */
export const A4_PORTRAIT_CONTENT_WIDTH_PX = getLetterPaperContentWidthPx('a4');

const PDF_EXPORT_ENDPOINT = '/api/pdf/export';

export type ExportElementToPdfOptions = {
  element: HTMLElement;
  fileName: string;
  /** Module / template name, used in validation logs (e.g. `daily-programme`). */
  documentType?: string;
  format?: PdfPageFormat;
  orientation?: 'portrait' | 'landscape';
  marginMm?: PdfMarginMm;
  /**
   * Lay the template out at a fixed CSS width so the PDF is identical
   * whatever device requested it. Defaults to the element's current width.
   */
  captureWidthPx?: number;
  /** `letter` uses the letter font (default: the common Noto stack). */
  typeface?: PdfTypeface;
  /** Running header repeated on every page (native text). */
  header?: {
    lines: string[];
    /** Space reserved for header content (inside margins). */
    heightMm?: number;
    /** Draw a horizontal rule below header. */
    drawRule?: boolean;
  };
  footer?: {
    /** Space reserved for footer content. */
    heightMm?: number;
    /** If true, render "Page X of Y" centered. */
    showPageNumbers?: boolean;
  };
  /**
   * Reserves `headerHeightMm` at the top of the first page (letterhead clearance).
   * Optionally draws a full-page stationery image underneath.
   * When `firstPageOnly` is true (default), page 2+ use normal margins only.
   */
  pageBackground?: {
    imageUrl?: string;
    headerHeightMm: number;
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
   * Source values from the structured data behind this document. After
   * generation the server extracts the PDF's text and refuses the export if
   * any of these is missing or mis-sequenced.
   */
  expectedFields?: PdfExpectedField[];
  /** @deprecated Rendering is vector/native text; kept so old call sites compile. */
  scale?: number;
  /** @deprecated Table headers now repeat on every page instead. */
  drawContinuationRule?: boolean;
};

/** The server refused or failed to produce the PDF. */
export class PdfExportError extends Error {
  readonly status: number;
  /** Populated when the generated PDF failed text validation (HTTP 422). */
  readonly issues: PdfValidationIssue[];

  constructor(message: string, status: number, issues: PdfValidationIssue[] = []) {
    super(message);
    this.name = 'PdfExportError';
    this.status = status;
    this.issues = issues;
  }

  get isValidationFailure(): boolean {
    return this.status === 422;
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Read failed'));
    reader.readAsDataURL(blob);
  });
}

/**
 * The server renders with networking off, so every image travels inline.
 * Reads from the live element (`currentSrc`) and writes to its clone.
 */
async function inlineImages(source: HTMLElement, clone: HTMLElement) {
  const originals = [...source.querySelectorAll('img')];
  const copies = [...clone.querySelectorAll('img')];
  await Promise.all(
    copies.map(async (copy, index) => {
      const original = originals[index];
      const url = original?.currentSrc || original?.src || copy.getAttribute('src');
      copy.removeAttribute('srcset');
      copy.removeAttribute('sizes');
      copy.removeAttribute('loading');
      if (!url || url.startsWith('data:')) return;
      try {
        const response = await fetch(url, { credentials: 'include' });
        if (!response.ok) return;
        copy.setAttribute('src', await blobToDataUrl(await response.blob()));
      } catch {
        // Leave the URL; the image is simply absent from the PDF.
      }
    }),
  );

  const sourceCanvases = [...source.querySelectorAll('canvas')];
  [...clone.querySelectorAll('canvas')].forEach((copy, index) => {
    try {
      const image = document.createElement('img');
      image.src = sourceCanvases[index].toDataURL('image/png');
      image.style.cssText = copy.style.cssText;
      image.width = copy.width;
      image.height = copy.height;
      copy.replaceWith(image);
    } catch {
      // Tainted canvas: nothing to copy.
    }
  });
}

/** Cloned form controls lose typed values; write them back as attributes. */
function syncFormValues(source: HTMLElement, clone: HTMLElement) {
  const originals = source.querySelectorAll('input, textarea, select');
  clone.querySelectorAll('input, textarea, select').forEach((copy, index) => {
    const original = originals[index];
    if (original instanceof HTMLTextAreaElement) {
      copy.textContent = original.value;
    } else if (original instanceof HTMLSelectElement) {
      [...(copy as HTMLSelectElement).options].forEach((option, optionIndex) => {
        option.toggleAttribute('selected', optionIndex === original.selectedIndex);
      });
    } else if (original instanceof HTMLInputElement) {
      if (original.type === 'checkbox' || original.type === 'radio') {
        copy.toggleAttribute('checked', original.checked);
      } else {
        copy.setAttribute('value', original.value);
      }
    }
  });
}

/** Viewport the page CSS is resolved against, so exports match on any device. */
const CSS_REFERENCE_VIEWPORT = { width: 1280, height: 800 };

/**
 * The page's stylesheets as one string for the server renderer.
 *
 * `@media` blocks are resolved here against a fixed desktop viewport and then
 * unwrapped: the server prints (print media, page-width viewport), which would
 * otherwise drop screen/desktop rules and apply the app's print-dialog rules.
 * Web-font faces are dropped; the server embeds its own Noto fonts.
 */
export function collectDocumentCss(): string {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = `position:fixed;left:-10000px;top:0;border:0;visibility:hidden;width:${CSS_REFERENCE_VIEWPORT.width}px;height:${CSS_REFERENCE_VIEWPORT.height}px;`;
  document.body.appendChild(frame);
  const reference = frame.contentWindow;

  const mediaMatches = (query: string): boolean => {
    if (!query.trim()) return true;
    try {
      return (reference ?? window).matchMedia(query).matches;
    } catch {
      return false;
    }
  };

  const serializeRules = (rules: CSSRuleList): string => {
    let css = '';
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSFontFaceRule) continue;
      if (rule instanceof CSSMediaRule) {
        if (mediaMatches(rule.media.mediaText)) css += serializeRules(rule.cssRules);
        continue;
      }
      if (rule instanceof CSSImportRule) {
        if (rule.styleSheet && mediaMatches(rule.media.mediaText)) {
          css += serializeSheet(rule.styleSheet);
        }
        continue;
      }
      const nested = (rule as CSSGroupingRule).cssRules;
      if (nested && !(rule instanceof CSSStyleRule) && !(rule instanceof CSSKeyframesRule)) {
        const text = rule.cssText;
        const brace = text.indexOf('{');
        if (brace > 0) {
          css += `${text.slice(0, brace)}{${serializeRules(nested)}}\n`;
          continue;
        }
      }
      css += `${rule.cssText}\n`;
    }
    return css;
  };

  const serializeSheet = (sheet: CSSStyleSheet): string => {
    try {
      return serializeRules(sheet.cssRules);
    } catch {
      // Cross-origin stylesheet: its rules are not readable.
      return '';
    }
  };

  try {
    return Array.from(document.styleSheets)
      .filter((sheet) => mediaMatches(sheet.media.mediaText))
      .map(serializeSheet)
      .join('\n');
  } finally {
    frame.remove();
  }
}

async function serializeElement(
  element: HTMLElement,
  options: { captureWidthPx?: number; hasPageBackground: boolean },
): Promise<{ html: string; captureWidthPx: number }> {
  const clone = element.cloneNode(true) as HTMLElement;
  syncFormValues(element, clone);
  await inlineImages(element, clone);

  if (!options.captureWidthPx) {
    const width = Math.ceil(element.getBoundingClientRect().width);
    return { html: clone.outerHTML, captureWidthPx: width > 0 ? width : 0 };
  }

  // Fixed-width capture: plain white sheet with the same inset the approved
  // layouts were designed with (none when letterhead clearance supplies it).
  clone.style.width = '100%';
  clone.style.maxWidth = '100%';
  clone.style.boxSizing = 'border-box';
  clone.style.boxShadow = 'none';
  clone.style.borderRadius = '0';
  clone.style.background = options.hasPageBackground ? 'transparent' : '#ffffff';
  clone.style.backgroundImage = 'none';
  clone.style.color = '#000000';
  clone.style.padding = options.hasPageBackground ? '0' : '24px';
  clone.style.fontSize = element.style.fontSize || '15px';
  clone.style.lineHeight = element.style.lineHeight || '1.75';
  const pre = clone.querySelector('pre');
  if (pre instanceof HTMLElement) {
    pre.style.margin = '0';
    pre.style.whiteSpace = 'pre-wrap';
    pre.style.fontSize = clone.style.fontSize;
    pre.style.lineHeight = clone.style.lineHeight;
    pre.style.color = '#000000';
  }
  return { html: clone.outerHTML, captureWidthPx: options.captureWidthPx };
}

function downloadPdfBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName.toLowerCase().endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Send an export request to the common PDF engine and return the PDF. */
export async function requestPdfExport(request: PdfExportRequest): Promise<Blob> {
  const response = await fetch(PDF_EXPORT_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as {
      error?: string;
      issues?: PdfValidationIssue[];
    } | null;
    throw new PdfExportError(
      payload?.error ?? 'Failed to generate PDF',
      response.status,
      payload?.issues ?? [],
    );
  }
  const blob = await response.blob();
  return blob.type === 'application/pdf'
    ? blob
    : new Blob([blob], { type: 'application/pdf' });
}

/**
 * Export a rendered template through the common server-side PDF engine.
 *
 * The element's markup and the page's CSS are sent to `/api/pdf/export`, which
 * renders them in Chromium with embedded Noto fonts, so all text in the result
 * is native, searchable Unicode text. Rejects with `PdfExportError` when the
 * server's post-generation text validation fails.
 */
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
    documentType = 'document',
    format = 'a4',
    orientation = 'portrait',
    marginMm = 10,
    header,
    footer,
    pageBackground,
    typeface,
    destination = 'download',
    documentInfo,
    expectedFields,
  } = options;

  const { html, captureWidthPx } = await serializeElement(element, {
    captureWidthPx: options.captureWidthPx,
    hasPageBackground: Boolean(pageBackground),
  });

  const blob = await requestPdfExport({
    documentType,
    html,
    css: collectDocumentCss(),
    fileName,
    format,
    orientation,
    marginMm:
      typeof marginMm === 'number'
        ? Math.max(0, Math.min(25, marginMm))
        : marginMm,
    header,
    footer,
    pageBackground,
    captureWidthPx: captureWidthPx || undefined,
    typeface,
    documentInfo,
    expectedFields,
  });

  if (destination === 'blob') return blob;
  downloadPdfBlob(blob, fileName);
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

