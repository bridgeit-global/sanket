'use client';

import { withLetterPaperClass } from '@/lib/letters/letter-layout';
import { UNSIZED_LETTER_TYPOGRAPHY } from '@/lib/letters/typography';
import { LETTER_FONT_STACK } from '@/lib/pdf/engine/types';
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Minus, Plus, RotateCcw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useTranslations } from '@/hooks/use-translations';
import { truncateAddressPincodesForLetter } from '@/lib/letters/format-address-master';
import {
  getLetterheadContentPaddingMm,
  resolveLetterheadUrl,
  stripLetterheadFromHtml,
} from '@/lib/letters/letterhead';
import {
  OTHER_PAGE_LINES_CSS,
  canHideOtherPageLines,
  hideOtherPageLines,
} from '@/lib/letters/preview-page-lines';
import {
  getLetterPageContentHeightCssPx,
  getLetterPaperContentWidthPx,
  getLetterPaperHeightPx,
  getLetterPaperWidthPx,
  LETTER_PAPER_DIMENSIONS_MM,
  LETTER_PAPER_MARGIN_MM,
  type LetterPaperSize,
} from '@/lib/letters/paper-size';
import type { LetterLocale } from '@/lib/letters/templates';
import {
  paginateLetterContentRoot,
} from '@/lib/pdf/page-breaks';
import { cn } from '@/lib/utils';

const PREVIEW_ZOOM_MIN = 0.5;
const PREVIEW_ZOOM_MAX = 2.5;
const PREVIEW_ZOOM_STEP = 0.1;

/** Preview/print HTML: keep full 6-digit address PINs (e.g. 400043). */
function withLetterPincodeDisplay(html: string, letterLocale: LetterLocale): string {
  return truncateAddressPincodesForLetter(html, letterLocale);
}

const LETTER_PREVIEW_CONTENT_CLASSES =
  // Templates use block margins / <br> for structure — do not use pre-wrap or
  // pretty-printed HTML indentation becomes huge blank lines in PDF/print.
  // Do NOT force font-size / line-height inherit — templates set their own
  // and must match PDF capture.
  '[&_.letter-content]:whitespace-normal [&_.letter-content]:text-black ' +
  // Closing / signature always right-aligned across every letter type.
  // !important so stored/editor HTML without inline styles still aligns.
  '[&_.letter-closing]:!text-right [&_.right-tab]:!text-right [&_.right-tab-sign]:!text-right [&_.signature]:!text-right [&_.signature-line]:!text-right';

const LETTER_CLOSING_ALIGN_SELECTOR =
  '.letter-closing, .right-tab, .right-tab-sign, .signature, .signature-line';

const LETTER_CLOSING_ALIGN_STYLE = `
${LETTER_CLOSING_ALIGN_SELECTOR} {
  display: block !important;
  width: 100% !important;
  max-width: 100% !important;
  box-sizing: border-box !important;
  text-align: right !important;
  padding-right: 0 !important;
  margin-left: 0 !important;
  margin-right: 0 !important;
}
`.trim();

/** Address/"To" blocks stay within letter width; long line1/line2 soft-wrap at commas. */
const LETTER_ADDRESS_WIDTH_SELECTOR = '.address, .recipient, .recipient-bottom';

const LETTER_ADDRESS_WIDTH_STYLE = `
${LETTER_ADDRESS_WIDTH_SELECTOR} {
  max-width: 100% !important;
  box-sizing: border-box !important;
  white-space: normal !important;
  overflow-wrap: anywhere !important;
  word-wrap: break-word !important;
  word-break: normal !important;
}
`.trim();

/** Ensure closing/signature sit flush on the paragraph's right edge. */
function applyLetterClosingAlignment(root: ParentNode): void {
  const doc = root instanceof Document ? root : root.ownerDocument;
  if (doc) {
    const styleHost =
      root instanceof Element ? root : doc.body ?? doc.documentElement;
    if (styleHost instanceof Element) {
      let styleEl = styleHost.querySelector(
        'style[data-letter-closing-align]',
      ) as HTMLStyleElement | null;
      if (!styleEl) {
        styleEl = doc.createElement('style');
        styleEl.setAttribute('data-letter-closing-align', 'true');
        styleEl.textContent = LETTER_CLOSING_ALIGN_STYLE;
        styleHost.insertBefore(styleEl, styleHost.firstChild);
      }
    }
  }

  root.querySelectorAll(LETTER_CLOSING_ALIGN_SELECTOR).forEach((node) => {
    if (!(node instanceof HTMLElement)) return;
    node.style.setProperty('display', 'block', 'important');
    node.style.setProperty('width', '100%', 'important');
    node.style.setProperty('max-width', '100%', 'important');
    node.style.setProperty('box-sizing', 'border-box', 'important');
    node.style.setProperty('text-align', 'right', 'important');
    node.style.setProperty('padding-right', '0', 'important');
    node.style.setProperty('margin-left', '0', 'important');
    node.style.setProperty('margin-right', '0', 'important');
  });
}

/** Keep To-address blocks within letter width (preview + PDF capture). */
function applyLetterAddressWidth(root: ParentNode): void {
  const doc = root instanceof Document ? root : root.ownerDocument;
  if (doc) {
    const styleHost =
      root instanceof Element ? root : doc.body ?? doc.documentElement;
    if (styleHost instanceof Element) {
      let styleEl = styleHost.querySelector(
        'style[data-letter-address-width]',
      ) as HTMLStyleElement | null;
      if (!styleEl) {
        styleEl = doc.createElement('style');
        styleEl.setAttribute('data-letter-address-width', 'true');
        styleEl.textContent = LETTER_ADDRESS_WIDTH_STYLE;
        styleHost.insertBefore(styleEl, styleHost.firstChild);
      } else {
        styleEl.textContent = LETTER_ADDRESS_WIDTH_STYLE;
      }
    }
  }

  root.querySelectorAll(LETTER_ADDRESS_WIDTH_SELECTOR).forEach((node) => {
    if (!(node instanceof HTMLElement)) return;
    node.style.setProperty('max-width', '100%', 'important');
    node.style.setProperty('box-sizing', 'border-box', 'important');
    node.style.setProperty('white-space', 'normal', 'important');
    node.style.setProperty('overflow-wrap', 'anywhere', 'important');
    node.style.setProperty('word-wrap', 'break-word', 'important');
    node.style.setProperty('word-break', 'normal', 'important');
  });
}

/** Prefix letter HTML so preview (dangerouslySetInnerHTML) also flush-aligns. */
function withLetterClosingAlignStyle(html: string): string {
  if (html.includes('data-letter-closing-align')) return html;
  return `<style data-letter-closing-align="true">${LETTER_CLOSING_ALIGN_STYLE}</style>${html}`;
}

function withLetterAddressWidthStyle(html: string): string {
  if (html.includes('data-letter-address-width')) return html;
  return `<style data-letter-address-width="true">${LETTER_ADDRESS_WIDTH_STYLE}</style>${html}`;
}

/**
 * Shared typography for preview / print / PDF so all three stay WYSIWYG.
 * Fallback for letters saved without their own size.
 */
const LETTER_PRINT_FONT_SIZE_PX = UNSIZED_LETTER_TYPOGRAPHY.fontSizePx;

const LETTER_PRINT_LINE_HEIGHT = UNSIZED_LETTER_TYPOGRAPHY.lineHeight;

const LETTER_PREVIEW_PAGE_GAP_PX = 16;

/** How far marks can reach beyond a line's box at the largest letter size. */
const LINE_OVERHANG_PX = 10;

/** Max dialog width so modal preview can use the full paper width at 96dpi. */
export function getLetterPreviewDialogMaxWidthClass(
  paperSize: LetterPaperSize,
): string {
  switch (paperSize) {
    case 'a4':
      return 'max-w-[min(100%,940px)]';
    case 'b5':
      return 'max-w-[min(100%,820px)]';
    case 'a5':
      return 'max-w-[min(100%,700px)]';
    default:
      return 'max-w-3xl';
  }
}

/**
 * Visual scale for on-screen preview only — canonical page dimensions stay at
 * 96dpi so pagination matches PDF/print; transform scale adjusts visibility.
 */
function computeLetterPreviewDisplayScale(
  containerWidthPx: number,
  paperSize: LetterPaperSize,
  variant: 'inline' | 'modal',
): number {
  const paperWidthPx = getLetterPaperWidthPx(paperSize);
  const availableWidthPx = Math.max(0, containerWidthPx - 8);
  if (availableWidthPx <= 0 || paperWidthPx <= 0) return 1;

  const fitScale = availableWidthPx / paperWidthPx;
  const maxScale =
    variant === 'modal'
      ? paperSize === 'a5'
        ? 1.2
        : paperSize === 'b5'
          ? 1.1
          : 1
      : 1;
  // Modal preview must stay inside the dialog. A floor above the fit scale
  // makes A4 wider than a phone and forces sideways scrolling.
  if (variant === 'modal') {
    return Math.min(maxScale, fitScale);
  }

  const minScale = 0.55;
  return Math.min(maxScale, Math.max(minScale, fitScale));
}

/** Same px/mm ratio as getLetterPageContentHeightCssPx — keeps padding aligned. */
function getLetterLayoutPxPerMm(paperSize: LetterPaperSize): number {
  const { widthMm } = LETTER_PAPER_DIMENSIONS_MM[paperSize];
  const marginMm = LETTER_PAPER_MARGIN_MM[paperSize];
  const contentWidthMm = Math.max(1, widthMm - marginMm * 2);
  return getLetterPaperContentWidthPx(paperSize) / contentWidthMm;
}

function getLetterBodyPaddingPx(
  paperSize: LetterPaperSize,
  hasLetterhead: boolean,
  isFirstPage: boolean,
): { top: number; right: number; bottom: number; left: number } {
  const pxPerMm = getLetterLayoutPxPerMm(paperSize);
  const marginMm = LETTER_PAPER_MARGIN_MM[paperSize];
  const side = marginMm * pxPerMm;
  const bottom = side;
  if (hasLetterhead && isFirstPage) {
    const headerPaddingMm = getLetterheadContentPaddingMm(paperSize);
    return {
      top: headerPaddingMm * pxPerMm,
      right: side,
      bottom,
      left: side,
    };
  }
  if (hasLetterhead) {
    return { top: side, right: side, bottom, left: side };
  }
  const paddingPx = paperSize === 'a4' ? 24 : 18;
  return {
    top: paddingPx,
    right: paddingPx,
    bottom,
    left: paddingPx,
  };
}

function paddingPxToCss(padding: {
  top: number;
  right: number;
  bottom: number;
  left: number;
}): string {
  return `${padding.top}px ${padding.right}px ${padding.bottom}px ${padding.left}px`;
}

export function createLetterExportElement(
  html: string,
  options?: {
    paperSize?: LetterPaperSize;
    letterLocale?: LetterLocale;
  },
): HTMLElement {
  const host = document.createElement('div');
  const letterLocale = options?.letterLocale ?? 'mr';
  const paperSize = options?.paperSize ?? 'a4';
  const contentHtml = withLetterPaperClass(
    withLetterPincodeDisplay(stripLetterheadFromHtml(html), letterLocale),
    paperSize,
  );
  const fontFamily = LETTER_FONT_STACK;

  host.innerHTML = withLetterAddressWidthStyle(withLetterClosingAlignStyle(contentHtml));
  const letterContent = host.querySelector('.letter-content');
  if (!(letterContent instanceof HTMLElement)) {
    host.style.position = 'relative';
    host.style.background = 'transparent';
    host.style.color = '#000';
    host.style.boxSizing = 'border-box';
    host.style.width = `${getLetterPaperContentWidthPx(paperSize)}px`;
    host.style.fontFamily = fontFamily;
    host.style.fontSize = `${LETTER_PRINT_FONT_SIZE_PX}px`;
    host.style.lineHeight = String(LETTER_PRINT_LINE_HEIGHT);
    applyLetterClosingAlignment(host);
    applyLetterAddressWidth(host);
    return host;
  }

  // Capture `.letter-content` directly (same node shape as LetterPreview) so
  // PDF typography and pagination match the inline/modal preview.
  letterContent.style.position = 'relative';
  letterContent.style.background = 'transparent';
  letterContent.style.color = '#000';
  letterContent.style.boxSizing = 'border-box';
  letterContent.style.width = `${getLetterPaperContentWidthPx(paperSize)}px`;
  letterContent.style.margin = '0';
  letterContent.style.whiteSpace = 'normal';
  letterContent.style.fontFamily = fontFamily;
  // Preserve template font-size / line-height.
  if (!letterContent.style.fontSize) {
    letterContent.style.fontSize = `${LETTER_PRINT_FONT_SIZE_PX}px`;
  }
  if (!letterContent.style.lineHeight) {
    letterContent.style.lineHeight = String(LETTER_PRINT_LINE_HEIGHT);
  }
  applyLetterClosingAlignment(letterContent);
  applyLetterAddressWidth(letterContent);

  return letterContent;
}

function clampPreviewZoom(value: number): number {
  return Math.min(
    PREVIEW_ZOOM_MAX,
    Math.max(PREVIEW_ZOOM_MIN, Math.round(value / PREVIEW_ZOOM_STEP) * PREVIEW_ZOOM_STEP),
  );
}

function clampPreviewZoomContinuous(value: number): number {
  return Math.min(PREVIEW_ZOOM_MAX, Math.max(PREVIEW_ZOOM_MIN, value));
}

function touchDistance(a: Touch, b: Touch): number {
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

export function LetterPreview({
  html,
  paperSize = 'a4',
  letterheadUrl,
  letterLocale,
  variant = 'inline',
  toolbarTarget = null,
}: {
  html: string;
  paperSize?: LetterPaperSize;
  letterheadUrl?: string | null;
  letterLocale: LetterLocale;
  variant?: 'inline' | 'modal';
  /** When set, zoom controls render into this node (e.g. modal action toolbar). */
  toolbarTarget?: HTMLElement | null;
}) {
  const { t } = useTranslations();
  const resolvedLetterhead = resolveLetterheadUrl(paperSize, letterheadUrl);
  const contentHtml = withLetterAddressWidthStyle(
    withLetterClosingAlignStyle(
      withLetterPaperClass(
        withLetterPincodeDisplay(stripLetterheadFromHtml(html), letterLocale),
        paperSize,
      ),
    ),
  );
  const hasLetterhead = Boolean(resolvedLetterhead);
  const headerPaddingMm = getLetterheadContentPaddingMm(paperSize);
  const firstPageContentHeightPx = getLetterPageContentHeightCssPx(
    paperSize,
    hasLetterhead,
    headerPaddingMm,
  );
  const subsequentPageContentHeightPx = hasLetterhead
    ? getLetterPageContentHeightCssPx(paperSize, false, 0)
    : firstPageContentHeightPx;
  const firstPagePaddingPx = getLetterBodyPaddingPx(
    paperSize,
    hasLetterhead,
    true,
  );
  const continuationPaddingPx = getLetterBodyPaddingPx(
    paperSize,
    hasLetterhead,
    false,
  );
  const firstPageBodyPadding = paddingPxToCss(firstPagePaddingPx);
  const continuationBodyPadding = paddingPxToCss(continuationPaddingPx);
  const contentWidthPx = getLetterPaperContentWidthPx(paperSize);

  const rootRef = useRef<HTMLDivElement>(null);
  const zoomFactorRef = useRef(1);
  const pinchRef = useRef<{
    startDistance: number;
    startZoom: number;
  } | null>(null);
  const [fitScale, setFitScale] = useState(1);
  const [zoomFactor, setZoomFactor] = useState(1);
  // Y offsets where each preview page begins — aligned to text-line bottoms
  // so glyphs are never clipped mid-line (same logic as PDF export).
  const [pageStartOffsetsPx, setPageStartOffsetsPx] = useState<number[]>([0]);

  const [wholeLines, setWholeLines] = useState(false);
  const pageContentRefs = useRef<Array<HTMLDivElement | null>>([]);

  const displayScale = fitScale * zoomFactor;
  const zoomPercent = Math.round(zoomFactor * 100);

  const setZoom = useCallback((next: number, snap = false) => {
    const clamped = snap ? clampPreviewZoom(next) : clampPreviewZoomContinuous(next);
    zoomFactorRef.current = clamped;
    setZoomFactor(clamped);
  }, []);

  const adjustZoom = useCallback(
    (delta: number) => {
      setZoom(zoomFactorRef.current + delta, true);
    },
    [setZoom],
  );

  const resetZoom = useCallback(() => {
    setZoom(1, true);
  }, [setZoom]);

  useLayoutEffect(() => {
    let cancelled = false;

    const recomputePages = () => {
      if (firstPageContentHeightPx <= 0) return;

      // Measure on an off-screen element identical to PDF capture so preview
      // page breaks cannot drift from CSS transform / inherit / padding.
      const measureHost = createLetterExportElement(contentHtml, {
        paperSize,
        letterLocale,
      });
      measureHost.style.position = 'fixed';
      measureHost.style.left = '-10000px';
      measureHost.style.top = '0';
      measureHost.style.visibility = 'hidden';
      measureHost.style.pointerEvents = 'none';
      // Match PDF capture bottom padding so scrollHeight / breaks stay identical.
      measureHost.style.paddingBottom = '6px';
      document.body.appendChild(measureHost);

      try {
        const starts = paginateLetterContentRoot(
          measureHost,
          firstPageContentHeightPx,
          hasLetterhead &&
            Math.abs(subsequentPageContentHeightPx - firstPageContentHeightPx) >
              0.5
            ? subsequentPageContentHeightPx
            : undefined,
        );

        if (cancelled) return;

        setPageStartOffsetsPx((prev) => {
          const next = starts.length > 0 ? starts : [0];
          if (
            prev.length === next.length &&
            prev.every((value, index) => value === next[index])
          ) {
            return prev;
          }
          return next;
        });
      } finally {
        measureHost.remove();
      }
    };

    recomputePages();

    let fontCancelled = false;
    void document.fonts?.ready.then(() => {
      if (!cancelled && !fontCancelled) recomputePages();
    });

    return () => {
      cancelled = true;
      fontCancelled = true;
    };
  }, [
    contentHtml,
    paperSize,
    letterLocale,
    hasLetterhead,
    firstPageContentHeightPx,
    subsequentPageContentHeightPx,
  ]);

  // Show each page's own lines whole instead of cutting across them.
  useLayoutEffect(() => {
    if (!canHideOtherPageLines()) return;
    setWholeLines(true);

    let showLines: Array<() => void> = [];
    const apply = () => {
      for (const show of showLines) show();
      showLines =
        pageStartOffsetsPx.length < 2
          ? []
          : pageStartOffsetsPx.flatMap((startPx, index) => {
              const content = pageContentRefs.current[index];
              return content
                ? [hideOtherPageLines(content, startPx, pageStartOffsetsPx[index + 1])]
                : [];
            });
    };

    let cancelled = false;
    apply();
    void document.fonts?.ready.then(() => {
      if (!cancelled) apply();
    });
    return () => {
      cancelled = true;
      for (const show of showLines) show();
    };
  }, [contentHtml, paperSize, pageStartOffsetsPx]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const updateFitScale = () => {
      const width = root.clientWidth;
      if (width <= 0) return;
      const next = computeLetterPreviewDisplayScale(width, paperSize, variant);
      setFitScale((prev) => (Math.abs(prev - next) < 0.001 ? prev : next));
    };

    updateFitScale();

    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver(() => updateFitScale());
    observer.observe(root);
    return () => observer.disconnect();
  }, [paperSize, variant]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const onWheel = (event: WheelEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      adjustZoom(event.deltaY < 0 ? PREVIEW_ZOOM_STEP : -PREVIEW_ZOOM_STEP);
    };

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 2) {
        pinchRef.current = null;
        return;
      }
      const distance = touchDistance(event.touches[0], event.touches[1]);
      if (distance < 8) return;
      pinchRef.current = {
        startDistance: distance,
        startZoom: zoomFactorRef.current,
      };
    };

    const onTouchMove = (event: TouchEvent) => {
      const pinch = pinchRef.current;
      if (!pinch || event.touches.length !== 2) return;
      event.preventDefault();
      const distance = touchDistance(event.touches[0], event.touches[1]);
      if (distance < 8 || pinch.startDistance < 8) return;
      setZoom(pinch.startZoom * (distance / pinch.startDistance));
    };

    const endPinch = () => {
      if (!pinchRef.current) return;
      pinchRef.current = null;
      setZoom(zoomFactorRef.current, true);
    };

    root.addEventListener('wheel', onWheel, { passive: false });
    root.addEventListener('touchstart', onTouchStart, { passive: true });
    root.addEventListener('touchmove', onTouchMove, { passive: false });
    root.addEventListener('touchend', endPinch);
    root.addEventListener('touchcancel', endPinch);
    return () => {
      root.removeEventListener('wheel', onWheel);
      root.removeEventListener('touchstart', onTouchStart);
      root.removeEventListener('touchmove', onTouchMove);
      root.removeEventListener('touchend', endPinch);
      root.removeEventListener('touchcancel', endPinch);
    };
  }, [adjustZoom, setZoom]);

  const paperWidthPx = getLetterPaperWidthPx(paperSize);
  const paperHeightPx = getLetterPaperHeightPx(paperSize);
  const scaledPaperWidthPx = paperWidthPx * displayScale;
  const scaledPaperHeightPx = paperHeightPx * displayScale;
  const pageShellStyle = {
    width: `${paperWidthPx}px`,
    height: `${paperHeightPx}px`,
    fontFamily: LETTER_FONT_STACK,
    transform: `scale(${displayScale})`,
    transformOrigin: 'top left',
  } as const;

  const zoomToolbar = (
    <div className="flex h-10 items-center gap-0.5 rounded-md border bg-background p-0.5">
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="h-9 w-9 shrink-0"
        aria-label={t('letterGeneration.previewZoom.zoomOut')}
        disabled={zoomFactor <= PREVIEW_ZOOM_MIN + 0.001}
        onClick={() => adjustZoom(-PREVIEW_ZOOM_STEP)}
      >
        <Minus className="size-4" />
      </Button>
      <span
        className="min-w-[3.5rem] text-center text-xs font-medium tabular-nums text-muted-foreground"
        aria-live="polite"
      >
        {t('letterGeneration.previewZoom.level', { percent: zoomPercent })}
      </span>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="h-9 w-9 shrink-0"
        aria-label={t('letterGeneration.previewZoom.zoomIn')}
        disabled={zoomFactor >= PREVIEW_ZOOM_MAX - 0.001}
        onClick={() => adjustZoom(PREVIEW_ZOOM_STEP)}
      >
        <Plus className="size-4" />
      </Button>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="h-9 w-9 shrink-0"
        aria-label={t('letterGeneration.previewZoom.reset')}
        disabled={Math.abs(zoomFactor - 1) < 0.001}
        onClick={resetZoom}
      >
        <RotateCcw className="size-4" />
      </Button>
    </div>
  );

  let toolbar: ReactNode = null;
  if (toolbarTarget) {
    toolbar = createPortal(zoomToolbar, toolbarTarget);
  } else {
    toolbar = (
      <div className="hidden flex-wrap items-center justify-end gap-2 md:flex">
        {zoomToolbar}
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      className={cn(
        'w-full min-w-0 max-w-full touch-pan-x touch-pan-y',
        !toolbarTarget && 'md:space-y-3',
      )}
    >
      {wholeLines ? <style>{OTHER_PAGE_LINES_CSS}</style> : null}
      {toolbar}

      <div
        className={cn(
          'min-w-0 max-w-full',
          zoomFactor > 1.001 ? 'overflow-x-auto' : 'overflow-x-hidden',
        )}
      >
        <div className="mx-auto max-w-none" style={{ width: scaledPaperWidthPx }}>
          {pageStartOffsetsPx.map((startOffsetPx, pageIndex) => {
            const nextStartPx = pageStartOffsetsPx[pageIndex + 1];
            const pageContentHeightPx =
              pageIndex === 0
                ? firstPageContentHeightPx
                : subsequentPageContentHeightPx;
            // Integer cuts — subpixel translateY leaves hairline glyph remnants.
            const renderStartPx =
              pageIndex === 0 ? 0 : Math.round(startOffsetPx);
            const renderEndPx =
              nextStartPx != null ? Math.round(nextStartPx) : undefined;
            // Clip ONLY to the safe break — never to the full page content height,
            // or a mid-line cut at the page bottom will slice glyphs.
            const sliceHeightPx =
              renderEndPx != null
                ? Math.max(0, renderEndPx - renderStartPx)
                : pageContentHeightPx;

            return (
              <div
                key={pageIndex}
                className="shrink-0"
                style={{
                  width: scaledPaperWidthPx,
                  height: scaledPaperHeightPx,
                  marginBottom:
                    pageIndex < pageStartOffsetsPx.length - 1
                      ? LETTER_PREVIEW_PAGE_GAP_PX
                      : undefined,
                }}
              >
                <div
                  className="relative overflow-hidden rounded-lg bg-white text-black shadow-sm ring-1 ring-black/10"
                  style={pageShellStyle}
                >
                  {resolvedLetterhead && pageIndex === 0 ? (
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-0 bg-no-repeat"
                      style={{
                        backgroundImage: `url("${resolvedLetterhead}")`,
                        backgroundSize: '100% 100%',
                      }}
                    />
                  ) : null}
                  <div
                    className="absolute inset-0"
                    style={{
                      padding:
                        pageIndex === 0
                          ? firstPageBodyPadding
                          : continuationBodyPadding,
                    }}
                  >
                    <div
                      className={wholeLines ? undefined : 'overflow-hidden'}
                      style={{
                        height: sliceHeightPx,
                        maxHeight: pageContentHeightPx,
                        // Room for marks that reach past the first and last line.
                        clipPath: wholeLines
                          ? `inset(-${LINE_OVERHANG_PX}px 0)`
                          : undefined,
                      }}
                    >
                      <div
                        ref={(node) => {
                          pageContentRefs.current[pageIndex] = node;
                        }}
                        className={LETTER_PREVIEW_CONTENT_CLASSES}
                        style={{
                          width: contentWidthPx,
                          maxWidth: '100%',
                          transform:
                            renderStartPx > 0
                              ? `translateY(-${renderStartPx}px)`
                              : undefined,
                        }}
                        // Letter HTML is generated from admin-editable templates stored in our database.
                        dangerouslySetInnerHTML={{ __html: contentHtml }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
