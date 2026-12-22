import {
  PDFDocument,
  PDFName,
  decodePDFRawStream,
  type PDFRawStream,
} from 'pdf-lib';
import { describe, expect, it } from 'vitest';

import {
  actualTextOfOperation,
  encodePdfTextString,
  parseContentOperations,
  parseToUnicodeCMap,
} from '@/lib/pdf/engine/content-stream';
import {
  consolidateActualTextSpans,
  extractTextLayer,
} from '@/lib/pdf/engine/text-layer';
import { normalizePdfText, validatePdfExport } from '@/lib/pdf/engine/validate';

const CMAP = `begincmap
3 beginbfchar
<0001> <0915>
<0002> <0941>
<0003> <0020>
endbfchar
1 beginbfrange
<0010> <0012> <0041>
endbfrange
endcmap`;

/** One-page PDF whose content stream and ToUnicode map are given verbatim. */
async function pdfWithContent(content: string, cmap = CMAP) {
  const document = await PDFDocument.create();
  const page = document.addPage([200, 200]);
  const { context } = document;
  const toUnicode = context.register(context.flateStream(cmap));
  const font = context.register(
    context.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: 'Test', ToUnicode: toUnicode }),
  );
  page.node.set(PDFName.of('Resources'), context.obj({ Font: { F1: font } }));
  page.node.set(
    PDFName.of('Contents'),
    context.register(context.flateStream(content)),
  );
  return PDFDocument.load(await document.save(), { updateMetadata: false });
}

const span = (text: string, body: string) =>
  `/Span<</ActualText ${encodePdfTextString(text)} >> BDC\n${body}\nEMC`;

describe('content stream parsing', () => {
  it('groups operands with their operator and reads ActualText', () => {
    const operations = parseContentOperations(
      `BT /F1 12 Tf ${span('र्ला', '<0001> Tj')} (a\\)b) Tj ET`,
    );
    expect(operations.map((operation) => operation.operator)).toEqual([
      'BT', 'Tf', 'BDC', 'Tj', 'EMC', 'Tj', 'ET',
    ]);
    expect(actualTextOfOperation(operations[2])).toBe('र्ला');
  });

  it('parses bfchar and bfrange ToUnicode entries', () => {
    const map = parseToUnicodeCMap(CMAP);
    expect(map.get(1)).toBe('क');
    expect(map.get(0x11)).toBe('B');
  });
});

describe('text layer', () => {
  it('prefers ActualText over glyph order and flags unmapped glyphs', async () => {
    const document = await pdfWithContent(
      `BT /F1 12 Tf 1 0 0 -1 0 20 Tm <0010> Tj ${span('कु', '5 0 Td <0002> Tj 5 0 Td <0001> Tj')} <0099> Tj ET`,
    );
    const extracted = extractTextLayer(document);
    expect(extracted.text).toBe('Aकु');
    expect(extracted.unmappedGlyphs).toEqual([{ font: 'Test', code: 0x99 }]);
  });

  it('moves a trailing 1:1 glyph out of a ligature span', async () => {
    // "कAु" drawn as [unmapped ligature for कA, ु]: MuPDF would repeat the ु.
    const document = await pdfWithContent(
      `BT /F1 12 Tf 1 0 0 -1 0 20 Tm ${span('कAु', '<0099> Tj 5 0 Td <0002> Tj')} 5 0 Td <0010> Tj ET`,
    );
    expect(consolidateActualTextSpans(document)).toBe(1);
    const saved = await PDFDocument.load(await document.save(), {
      updateMetadata: false,
    });
    const extracted = extractTextLayer(saved);
    expect(extracted.text).toBe('कAुA');
    expect(extracted.unmappedGlyphs).toEqual([]);

    const stream = Buffer.from(
      decodePDFRawStream(saved.getPage(0).node.Contents() as PDFRawStream).decode(),
    ).toString('latin1');
    expect(stream).toContain(`${encodePdfTextString('कA')} >> BDC\n<0099> Tj\nEMC`);
    expect(stream).toContain('5 0 Td <0002> Tj');
  });

  it('leaves spans that already read correctly untouched', async () => {
    const document = await pdfWithContent(
      `BT /F1 12 Tf 1 0 0 -1 0 20 Tm ${span('कु', '<0001> Tj 5 0 Td <0002> Tj')} ET`,
    );
    expect(consolidateActualTextSpans(document)).toBe(0);
  });
});

describe('validatePdfExport', () => {
  const base = {
    documentType: 'daily-programme',
    fontCoverage: new Set([...'Annual Day 11:00 AM मंदिर'].map((c) => c.codePointAt(0) ?? 0)),
  };
  const extracted = (text: string) => ({
    text,
    pageTexts: [text],
    pageCount: 1,
    unmappedGlyphs: [],
    fontsWithoutToUnicode: [],
  });

  it('ignores whitespace, case and line-break differences', () => {
    expect(normalizePdfText('Annual\n Day')).toBe(normalizePdfText('ANNUAL DAY'));
    expect(
      validatePdfExport({
        ...base,
        renderedLines: ['Annual Day', '11:00 AM'],
        expectedFields: [{ field: 'title', value: 'Annual  Day', recordId: '7' }],
        extracted: extracted('ANNUAL DAY\n11:00\nAM'),
      }),
    ).toEqual([]);
  });

  it('reports missing text with document type, field and record id', () => {
    const issues = validatePdfExport({
      ...base,
      renderedLines: ['11:00'],
      expectedFields: [{ field: 'startTime', value: '11:00 AM', recordId: '7' }],
      extracted: extracted('11:00'),
    });
    expect(issues).toContainEqual(
      expect.objectContaining({
        documentType: 'daily-programme',
        field: 'startTime',
        recordId: '7',
      }),
    );
  });

  it('rejects mis-sequenced Devanagari, NULLs and uncovered characters', () => {
    const issues = validatePdfExport({
      ...base,
      renderedLines: ['मंदिर', '📅'],
      extracted: extracted('मंिदर\u0000'),
    });
    const messages = issues.map((issue) => issue.message).join('\n');
    expect(messages).toContain('wrongly sequenced');
    expect(messages).toContain('NULL');
    expect(messages).toContain('U+1F4C5');
  });
});
