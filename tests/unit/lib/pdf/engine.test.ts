import { readFileSync } from 'node:fs';
import path from 'node:path';

import fontkit, { create as openFont } from '@pdf-lib/fontkit';
import {
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  decodePDFRawStream,
} from 'pdf-lib';
import { describe, expect, it } from 'vitest';

import {
  actualTextOfOperation,
  encodePdfTextString,
  parseContentOperations,
  parseToUnicodeCMap,
} from '@/lib/pdf/engine/content-stream';
import {
  extractTextLayer,
  repairTextLayer,
} from '@/lib/pdf/engine/text-layer';
import { buildPdfDocumentHtml } from '@/lib/pdf/engine/html';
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

});

const FONT_BYTES = readFileSync(
  path.join(process.cwd(), 'public/fonts/NotoSansDevanagari-Regular.ttf'),
);
const FONT = openFont(FONT_BYTES);
const UNITS = FONT.unitsPerEm;
const SIZE = 10;

const glyphOf = (character: string) =>
  FONT.glyphForCodePoint(character.codePointAt(0) as number);
const hex = (character: string) =>
  `<${glyphOf(character).id.toString(16).padStart(4, '0')}>`;
/** Advance of a character's glyph in text space units at `SIZE`. */
const advanceOf = (character: string) =>
  (glyphOf(character).advanceWidth * SIZE) / UNITS;

/** One-page PDF that draws `content` with the real Devanagari font as /F1. */
async function pdfWithRealFont(content: string, fontBytes = FONT_BYTES) {
  const document = await PDFDocument.create();
  document.registerFontkit(fontkit);
  const font = await document.embedFont(fontBytes, { subset: false });
  const page = document.addPage([300, 100]);
  page.node.set(
    PDFName.of('Resources'),
    document.context.obj({ Font: { F1: font.ref } }),
  );
  page.node.set(
    PDFName.of('Contents'),
    document.context.register(document.context.flateStream(content)),
  );
  const loaded = await PDFDocument.load(await document.save(), {
    updateMetadata: false,
  });
  // Map the glyphs used below, as Chromium's ToUnicode would.
  const entries = [...'कमिु'].map(
    (character) =>
      `${hex(character)} <${(character.codePointAt(0) as number).toString(16).padStart(4, '0')}>`,
  );
  const fonts = loaded.getPage(0).node.Resources()?.lookup(PDFName.of('Font'), PDFDict);
  fonts?.lookup(PDFName.of('F1'), PDFDict).set(
    PDFName.of('ToUnicode'),
    loaded.context.register(
      loaded.context.flateStream(
        `begincmap\n${entries.length} beginbfchar\n${entries.join('\n')}\nendbfchar\nendcmap`,
      ),
    ),
  );
  return loaded;
}

async function repaired(content: string) {
  const document = await pdfWithRealFont(content);
  const changed = repairTextLayer(document);
  const saved = await PDFDocument.load(await document.save(), {
    updateMetadata: false,
  });
  const stream = Buffer.from(
    decodePDFRawStream(saved.getPage(0).node.Contents() as PDFRawStream).decode(),
  ).toString('latin1');
  const program = saved.context
    .enumerateIndirectObjects()
    .map(([, object]) => object)
    .find(
      (object): object is PDFRawStream =>
        object instanceof PDFRawStream && object.dict.has(PDFName.of('Length1')),
    );
  return {
    changed,
    stream,
    glyphText: extractTextLayer(saved, { ignoreActualText: true }).text,
    text: extractTextLayer(saved).text,
    glyphCount: program
      ? openFont(Buffer.from(decodePDFRawStream(program).decode())).numGlyphs
      : null,
  };
}

describe('repairTextLayer', () => {
  // "कि" as Chromium draws it: the vowel sign first, then the consonant.
  const visualOrder = `${hex('ि')} Tj ${advanceOf('ि')} 0 Td ${hex('क')} Tj`;

  it('replaces a reordered cluster by one glyph that reads in order', async () => {
    const before = await pdfWithRealFont(
      `BT /F1 ${SIZE} Tf 1 0 0 -1 10 50 Tm ${span('कि', visualOrder)} ET`,
    );
    expect(extractTextLayer(before, { ignoreActualText: true }).text).toBe('िक');

    const result = await repaired(
      `BT /F1 ${SIZE} Tf 1 0 0 -1 10 50 Tm ${span('कि', visualOrder)} ET`,
    );
    expect(result.changed).toBe(1);
    expect(result.glyphText).toBe('कि');
    expect(result.text).toBe('कि');
    expect(result.glyphCount).toBe(FONT.numGlyphs + 1);
    expect(result.stream).not.toContain('/Span');
  });

  it('puts a nonspacing mark on a zero-width glyph after its cluster', async () => {
    // "कु": the vowel sign is drawn under the consonant and does not advance.
    const result = await repaired(
      `BT /F1 ${SIZE} Tf 1 0 0 -1 10 50 Tm ${span('कु', `${hex('क')} Tj ${advanceOf('क') - 2} 1 Td ${hex('ु')} Tj`)} ET`,
    );
    expect(result.glyphText).toBe('कु');
    expect(result.text).toBe('कु');
    // The cluster glyph (reading "क") and the carrier (reading "ु").
    expect(result.glyphCount).toBe(FONT.numGlyphs + 2);
    // Both are one text object inside the span.
    expect(result.stream).toMatch(/BDC <[0-9A-F]{8}> Tj EMC/);
  });

  it('keeps the position of the text that follows a cluster', async () => {
    const width = advanceOf('ि') + advanceOf('क');
    const result = await repaired(
      `BT /F1 ${SIZE} Tf 1 0 0 -1 10 50 Tm ${span('कि', visualOrder)} ${advanceOf('क')} 0 Td ${hex('म')} Tj ET`,
    );
    expect(result.glyphText).toBe('किम');
    // The cluster glyph advances by the cluster's width: no `Td` is needed
    // before the next glyph.
    expect(result.stream).not.toMatch(/ Td/);
    expect(width).toBeGreaterThan(0);
  });

  it('unwraps a span whose glyphs already read correctly', async () => {
    const result = await repaired(
      `BT /F1 ${SIZE} Tf 1 0 0 -1 10 50 Tm ${span('कम', `${hex('क')} Tj ${advanceOf('क')} 0 Td ${hex('म')} Tj`)} ET`,
    );
    expect(result.changed).toBe(1);
    expect(result.stream).not.toContain('/Span');
    expect(result.glyphText).toBe('कम');
    expect(result.glyphCount).toBeNull();
  });

  it('moves a synthetic italic slant from the text matrix into the glyphs', async () => {
    const result = await repaired(
      `BT /F1 ${SIZE} Tf 1 0 .25 -1 10 50 Tm ${hex('क')} Tj ${hex('म')} Tj ET`,
    );
    expect(result.changed).toBe(1);
    expect(result.stream).toContain('1 0 0 -1 10 50 Tm');
    expect(result.glyphText).toBe('कम');
    expect(result.glyphCount).toBe(FONT.numGlyphs + 2);
  });

  it('folds kerning into the preceding advance', async () => {
    const kerned = advanceOf('क') - 0.5;
    const result = await repaired(
      `BT /F1 ${SIZE} Tf 1 0 0 -1 10 50 Tm ${hex('क')} Tj ${kerned} 0 Td ${hex('म')} Tj ET`,
    );
    expect(result.changed).toBe(1);
    expect(result.stream).not.toMatch(/ Td/);
    expect(result.glyphText).toBe('कम');
  });

  it('leaves right-to-left spans and plain text untouched', async () => {
    const rtl = await repaired(
      `BT /F1 ${SIZE} Tf 1 0 0 -1 10 50 Tm ${span('اب', `${hex('क')} Tj`)} ET`,
    );
    expect(rtl.changed).toBe(0);
    const plain = await repaired(
      `BT /F1 ${SIZE} Tf 1 0 0 -1 10 50 Tm ${hex('क')} Tj ${hex('म')} Tj ET`,
    );
    expect(plain.changed).toBe(0);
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

describe('letter font', () => {
  const letterFont = (fileName: string) =>
    readFileSync(path.join(process.cwd(), 'public/fonts', fileName));

  // The regular file carries hdmx / LTSH tables, which used to disable the repair.
  it.each(['SakalMarathi-Regular.ttf', 'EOfficeMarathi-Bold.ttf'])(
    'repairs reordered clusters set in %s',
    async (fileName) => {
      const bytes = letterFont(fileName);
      const font = openFont(bytes);
      const code = (character: string) =>
        font.glyphForCodePoint(character.codePointAt(0) as number);
      const show = (character: string) =>
        `<${code(character).id.toString(16).padStart(4, '0')}> Tj`;
      const advance = (code('ि').advanceWidth * SIZE) / font.unitsPerEm;
      const document = await pdfWithRealFont(
        `BT /F1 ${SIZE} Tf 1 0 0 -1 10 50 Tm ${span('कि', `${show('ि')} ${advance} 0 Td ${show('क')}`)} ET`,
        bytes,
      );
      expect(repairTextLayer(document)).toBe(1);
      const saved = await PDFDocument.load(await document.save(), {
        updateMetadata: false,
      });
      expect(extractTextLayer(saved, { ignoreActualText: true }).text).toBe('कि');
    },
  );

  it('is used for letters only', async () => {
    const rule = 'body * { font-family: "Sakal Marathi"';
    const request = { documentType: 'letter', html: '<p>पत्र</p>' };
    expect(await buildPdfDocumentHtml({ ...request, typeface: 'letter' })).toContain(rule);
    expect(await buildPdfDocumentHtml(request)).not.toContain(rule);
  });
});
