'use client';

import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  buildDraftLetterPreviewHtml,
  DRAFT_LETTER_PREVIEW_STYLES,
} from '@/lib/draft-letters/preview-html';
import type { DraftLetterRecord } from '@/lib/draft-letters/types';
import {
  getLetterheadContentPaddingMm,
  resolveLetterheadUrl,
} from '@/lib/letters/letterhead';
import {
  getLetterPaperHeightPx,
  getLetterPaperWidthPx,
  LETTER_PAPER_MARGIN_MM,
} from '@/lib/letters/paper-size';
import { cn } from '@/lib/utils';

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2.5;
const ZOOM_STEP = 0.1;

export function DraftLetterPreview({
  draft,
  className,
  showToolbar = true,
}: {
  draft: DraftLetterRecord;
  className?: string;
  showToolbar?: boolean;
}) {
  const paperSize = 'a4' as const;
  const letterheadUrl = resolveLetterheadUrl(paperSize, null);
  const headerPaddingMm = getLetterheadContentPaddingMm(paperSize);
  const pageWidthPx = getLetterPaperWidthPx(paperSize);
  const pageHeightPx = getLetterPaperHeightPx(paperSize);
  const marginMm = LETTER_PAPER_MARGIN_MM[paperSize];

  const scrollRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [fitScale, setFitScale] = useState(1);

  const html = buildDraftLetterPreviewHtml(draft);

  const clampZoom = useCallback((z: number) => {
    return Math.min(
      ZOOM_MAX,
      Math.max(ZOOM_MIN, Math.round(z / ZOOM_STEP) * ZOOM_STEP),
    );
  }, []);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => {
      const available = el.clientWidth - 24;
      if (available <= 0) return;
      setFitScale(Math.min(1, available / pageWidthPx));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pageWidthPx]);

  const scale = fitScale * zoom;

  return (
    <div className={cn('flex min-h-0 flex-col gap-3', className)}>
      {showToolbar ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-10"
            onClick={() => setZoom((z) => clampZoom(z - ZOOM_STEP))}
          >
            <Minus className="mr-1 h-4 w-4" />
            Zoom out
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-10"
            onClick={() => setZoom((z) => clampZoom(z + ZOOM_STEP))}
          >
            <Plus className="mr-1 h-4 w-4" />
            Zoom in
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-10"
            onClick={() => setZoom(1)}
          >
            <RotateCcw className="mr-1 h-4 w-4" />
            Reset zoom
          </Button>
          <span className="text-sm text-muted-foreground">
            {Math.round(zoom * 100)}%
          </span>
        </div>
      ) : null}

      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-auto rounded-md border bg-muted/30 p-3"
        id="draft-letter-print-root"
      >
        <div
          className="mx-auto origin-top"
          style={{
            width: pageWidthPx,
            transform: `scale(${scale})`,
            transformOrigin: 'top center',
          }}
        >
          <div
            className="relative bg-white shadow-md"
            style={{
              width: pageWidthPx,
              minHeight: pageHeightPx,
              backgroundImage: letterheadUrl
                ? `url(${letterheadUrl})`
                : undefined,
              backgroundSize: '100% auto',
              backgroundRepeat: 'no-repeat',
              padding: `${headerPaddingMm}mm ${marginMm}mm ${marginMm}mm ${marginMm}mm`,
              boxSizing: 'border-box',
            }}
          >
            <style>{DRAFT_LETTER_PREVIEW_STYLES}</style>
            <div
              className="dl-preview-content min-w-0"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}