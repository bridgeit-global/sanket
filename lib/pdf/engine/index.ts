import { PDFDocument } from 'pdf-lib';

import { launchPdfBrowser } from '@/lib/pdf/engine/chromium';
import { PDF_FONT_FACES, loadPdfFontCoverage } from '@/lib/pdf/engine/fonts';
import { buildPdfDocumentHtml } from '@/lib/pdf/engine/html';
import {
  repairTextLayer,
  extractTextLayer,
} from '@/lib/pdf/engine/text-layer';
import {
  PdfValidationError,
  type PdfDocumentInfo,
  type PdfExportRequest,
} from '@/lib/pdf/engine/types';
import { validatePdfExport } from '@/lib/pdf/engine/validate';

export * from '@/lib/pdf/engine/types';

export type PdfExportResult = {
  pdf: Uint8Array;
  pageCount: number;
  /** Logical text read back from the finished PDF. */
  text: string;
};

type RenderedPage = { pdf: Buffer; renderedLines: string[] };

async function renderWithChromium(html: string): Promise<RenderedPage> {
  const { browser, close } = await launchPdfBrowser();
  try {
    // The document is self-contained: no scripts run and nothing is fetched.
    const context = await browser.newContext({ javaScriptEnabled: false });
    await context.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith('data:') || url.startsWith('about:')) {
        return route.continue();
      }
      return route.abort();
    });
    const page = await context.newPage();
    // Print media is required: Chromium only repeats table headers across
    // pages when paginating for print. Callers send CSS already resolved for
    // their layout (see `collectDocumentCss` on the client).
    await page.emulateMedia({ media: 'print' });
    await page.setContent(html, { waitUntil: 'load' });

    const failedFonts = await page.evaluate(async (faces) => {
      await Promise.all(
        faces.map((face) =>
          document.fonts
            .load(`${face.weight} 16px "${face.family}"`)
            .catch(() => undefined),
        ),
      );
      await document.fonts.ready;
      const loaded = new Set(
        [...document.fonts]
          .filter((font) => font.status === 'loaded')
          .map((font) => `${font.family.replace(/["']/g, '')}:${font.weight}`),
      );
      return faces
        .filter((face) => !loaded.has(`${face.family}:${face.weight}`))
        .map((face) => `${face.family} ${face.weight}`);
    }, PDF_FONT_FACES.map(({ family, weight }) => ({ family, weight })));
    if (failedFonts.length > 0) {
      throw new Error(`PDF fonts failed to load: ${failedFonts.join(', ')}`);
    }

    const renderedLines = await page.evaluate(() => {
      const root = document.querySelector('.pdf-export-root') as HTMLElement | null;
      return (root?.innerText ?? '')
        .split(/[\n\t]+/)
        .map((line) => line.trim())
        .filter(Boolean);
    });

    const pdf = await page.pdf({
      preferCSSPageSize: true,
      printBackground: true,
      tagged: true,
    });
    return { pdf, renderedLines };
  } finally {
    await close();
  }
}

function applyDocumentInfo(
  document: PDFDocument,
  info: PdfDocumentInfo | undefined,
  fallbackTitle: string | undefined,
): void {
  const title = info?.title ?? fallbackTitle;
  if (title) document.setTitle(title, { showInWindowTitleBar: true });
  if (info?.subject) document.setSubject(info.subject);
  if (info?.author) document.setAuthor(info.author);
  if (info?.keywords) {
    document.setKeywords(
      info.keywords
        .split(',')
        .map((keyword) => keyword.trim())
        .filter(Boolean),
    );
  }
  document.setCreator(info?.creator ?? 'eOffice');
  document.setProducer(info?.producer ?? 'eOffice PDF Export');
}

/**
 * The one PDF export path for every module: HTML template → Chromium (HarfBuzz
 * shaping, embedded Noto fonts) → native-text PDF → read the text back and
 * compare it with the source. Throws `PdfValidationError` instead of returning
 * a PDF whose text does not match.
 */
export async function exportPdf(
  request: PdfExportRequest,
): Promise<PdfExportResult> {
  const html = await buildPdfDocumentHtml(request);
  const { pdf: rawPdf, renderedLines } = await renderWithChromium(html);

  const document = await PDFDocument.load(rawPdf, { updateMetadata: false });
  repairTextLayer(document);
  applyDocumentInfo(document, request.documentInfo, request.fileName);
  const pdf = await document.save({ useObjectStreams: false });

  // Validate the bytes that will actually be delivered.
  const delivered = await PDFDocument.load(pdf, { updateMetadata: false });
  const extracted = extractTextLayer(delivered);
  const headerLines = (request.header?.lines ?? []).filter((line) => line.trim());
  const issues = validatePdfExport({
    documentType: request.documentType,
    renderedLines:
      request.validateHtmlText === false
        ? headerLines
        : [...headerLines, ...renderedLines],
    expectedFields: request.expectedFields,
    extracted,
    glyphText: extractTextLayer(delivered, { ignoreActualText: true }).text,
    fontCoverage: await loadPdfFontCoverage(),
  });

  if (issues.length > 0) {
    for (const issue of issues) {
      console.error(
        `[pdf-export] validation failed documentType=${issue.documentType} field=${issue.field} recordId=${issue.recordId ?? '-'}: ${issue.message}`,
      );
    }
    throw new PdfValidationError(issues);
  }

  return { pdf, pageCount: extracted.pageCount, text: extracted.text };
}
