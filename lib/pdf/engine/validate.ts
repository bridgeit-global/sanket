import type { ExtractedTextLayer } from '@/lib/pdf/engine/text-layer';
import type {
  PdfExpectedField,
  PdfValidationIssue,
} from '@/lib/pdf/engine/types';

const IGNORABLE = /[\s­͏؜​-‏‪-‮⁠-⁩︀-️﻿]/g;
const RTL = /[֐-ࣿיִ-﷿ﹰ-﻿]/;
const MAX_ISSUES = 50;

/**
 * Fold away the differences the export is allowed to introduce: whitespace and
 * line breaks, invisible format characters, compatibility forms and case
 * (CSS `text-transform`).
 */
export function normalizePdfText(value: string): string {
  return value.normalize('NFKC').replace(IGNORABLE, '').toLowerCase();
}

function describe(codePoint: number): string {
  return `"${String.fromCodePoint(codePoint)}" (U+${codePoint
    .toString(16)
    .toUpperCase()
    .padStart(4, '0')})`;
}

function excerpt(value: string): string {
  const flat = value.replace(/\s+/g, ' ').trim();
  return flat.length > 60 ? `${flat.slice(0, 57)}…` : flat;
}

function countCodePoints(value: string): Map<number, number> {
  const counts = new Map<number, number>();
  for (const char of value) {
    const codePoint = char.codePointAt(0) ?? 0;
    counts.set(codePoint, (counts.get(codePoint) ?? 0) + 1);
  }
  return counts;
}

export type PdfValidationInput = {
  documentType: string;
  /** Text Chromium laid out, one entry per rendered line / table cell. */
  renderedLines: string[];
  /** Source values from the structured data behind the export. */
  expectedFields?: PdfExpectedField[];
  extracted: ExtractedTextLayer;
  /**
   * The text as viewers that ignore ActualText read it: every glyph through
   * its own ToUnicode entry, in drawing order (PDFKit, pdf.js, PDFium's copy).
   */
  glyphText?: string;
  /** Code points the embedded fonts cover. */
  fontCoverage: Set<number>;
};

/** Compare the PDF's extracted text layer with what was meant to be in it. */
export function validatePdfExport(
  input: PdfValidationInput,
): PdfValidationIssue[] {
  const { documentType, extracted } = input;
  const issues: PdfValidationIssue[] = [];
  const add = (field: string, message: string, recordId?: string) => {
    issues.push({ documentType, field, recordId, message });
  };

  const haystack = normalizePdfText(extracted.text);
  const glyphHaystack =
    input.glyphText === undefined ? null : normalizePdfText(input.glyphText);
  const readsFromGlyphs = (needle: string) =>
    glyphHaystack === null || RTL.test(needle) || glyphHaystack.includes(needle);
  const GLYPH_ORDER_MESSAGE =
    'reads wrongly when copied from viewers that ignore ActualText (its glyphs do not spell it in order).';
  const renderedText = input.renderedLines.join('\n');

  if (extracted.pageCount === 0) {
    add('document', 'The PDF has no pages.');
  }
  if (normalizePdfText(renderedText) && !haystack) {
    add('document', 'The PDF has no extractable text layer (image-only output).');
  }
  for (const font of extracted.fontsWithoutToUnicode) {
    add('fonts', `Font ${font} is embedded without a ToUnicode map.`);
  }
  if (extracted.unmappedGlyphs.length > 0) {
    const fonts = [...new Set(extracted.unmappedGlyphs.map((g) => g.font))];
    add(
      'glyphs',
      `${extracted.unmappedGlyphs.length} text glyph(s) have no Unicode mapping (${fonts.join(', ')}).`,
    );
  }
  if (extracted.text.includes('\u0000')) {
    add('text', 'Extracted text contains NULL characters.');
  }
  if (extracted.text.includes('�') && !renderedText.includes('�')) {
    add('text', 'Extracted text contains replacement characters (U+FFFD).');
  }

  // Characters no embedded font can draw would print as blank boxes.
  const uncovered = new Set<number>();
  for (const char of renderedText.replace(IGNORABLE, '')) {
    const codePoint = char.codePointAt(0) ?? 0;
    if (codePoint >= 0x20 && !input.fontCoverage.has(codePoint)) {
      uncovered.add(codePoint);
    }
  }
  if (uncovered.size > 0) {
    add(
      'glyphs',
      `No embedded font has a glyph for ${[...uncovered].slice(0, 8).map(describe).join(', ')}.`,
    );
  }

  for (const expected of input.expectedFields ?? []) {
    const needle = normalizePdfText(expected.value ?? '');
    if (!needle) continue;
    if (haystack.includes(needle)) {
      if (!readsFromGlyphs(needle)) {
        add(
          expected.field,
          `"${excerpt(expected.value)}" ${GLYPH_ORDER_MESSAGE}`,
          expected.recordId,
        );
      }
      continue;
    }
    if (RTL.test(needle) && containsAllCharacters(haystack, needle)) continue;
    add(
      expected.field,
      `"${excerpt(expected.value)}" is missing or wrongly sequenced in the PDF text.`,
      expected.recordId,
    );
  }

  for (const line of input.renderedLines) {
    const needle = normalizePdfText(line);
    if (!needle) continue;
    if (haystack.includes(needle)) {
      if (!readsFromGlyphs(needle)) {
        add('content', `"${excerpt(line)}" ${GLYPH_ORDER_MESSAGE}`);
      }
      continue;
    }
    // Right-to-left runs are stored in visual order; completeness is checked below.
    if (RTL.test(needle)) continue;
    add(
      'content',
      `"${excerpt(line)}" is missing or wrongly sequenced in the PDF text.`,
    );
  }

  // Completeness: nothing rendered may be absent from the text layer.
  const available = countCodePoints(haystack);
  const missing: string[] = [];
  for (const [codePoint, needed] of countCodePoints(
    normalizePdfText(renderedText),
  )) {
    const have = available.get(codePoint) ?? 0;
    if (have < needed) {
      missing.push(`${describe(codePoint)} ×${needed - have}`);
    }
  }
  if (missing.length > 0) {
    add(
      'content',
      `Characters missing from the PDF text: ${missing.slice(0, 12).join(', ')}.`,
    );
  }

  return issues.slice(0, MAX_ISSUES);
}

function containsAllCharacters(haystack: string, needle: string): boolean {
  const available = countCodePoints(haystack);
  for (const [codePoint, needed] of countCodePoints(needle)) {
    if ((available.get(codePoint) ?? 0) < needed) return false;
  }
  return true;
}
