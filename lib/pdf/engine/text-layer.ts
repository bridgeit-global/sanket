import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  decodePDFRawStream,
  type PDFContext,
  type PDFDocument,
  type PDFObject,
} from 'pdf-lib';

import {
  UnsupportedContentStreamError,
  actualTextOfOperation,
  encodePdfTextString,
  parseContentOperations,
  parseToUnicodeCMap,
  stringTokenBytes,
  type ContentOperation,
  type ContentToken,
} from '@/lib/pdf/engine/content-stream';

type FontInfo = {
  baseFont: string;
  bytesPerCode: 1 | 2;
  toUnicode: Map<number, string> | null;
  /** Glyph advance in 1/1000 text units; null when the font has no CID widths. */
  widthOf: ((code: number) => number) | null;
};

type FontTable = Map<string, FontInfo>;

export type UnmappedGlyph = { font: string; code: number };

export type ExtractedTextLayer = {
  /** Logical text of the whole document, pages separated by form feeds. */
  text: string;
  pageTexts: string[];
  pageCount: number;
  /** Glyphs drawn as text that no ToUnicode entry or ActualText span covers. */
  unmappedGlyphs: UnmappedGlyph[];
  /** Fonts used for text that carry no ToUnicode CMap at all. */
  fontsWithoutToUnicode: string[];
};

const MAX_FORM_DEPTH = 8;
const RTL_PATTERN = /[֐-ࣿיִ-﷿ﹰ-﻿]/;

function streamText(stream: PDFRawStream): string {
  return Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1');
}

function lookupDict(
  context: PDFContext,
  value: PDFObject | undefined,
): PDFDict | undefined {
  const resolved = value instanceof PDFRef ? context.lookup(value) : value;
  return resolved instanceof PDFDict ? resolved : undefined;
}

function lookupStream(
  context: PDFContext,
  value: PDFObject | undefined,
): PDFRawStream | undefined {
  const resolved = value instanceof PDFRef ? context.lookup(value) : value;
  return resolved instanceof PDFRawStream ? resolved : undefined;
}

function nameOf(dict: PDFDict, key: string): string {
  const value = dict.get(PDFName.of(key));
  return value instanceof PDFName ? value.asString() : '';
}

/** Advance widths of a Type0 font's descendant CID font (`/W`, `/DW`). */
function cidWidths(
  context: PDFContext,
  font: PDFDict,
): ((code: number) => number) | null {
  if (nameOf(font, 'Subtype') !== '/Type0') return null;
  const descendantsRef = font.get(PDFName.of('DescendantFonts'));
  const descendants =
    descendantsRef instanceof PDFRef ? context.lookup(descendantsRef) : descendantsRef;
  if (!(descendants instanceof PDFArray) || descendants.size() === 0) return null;
  const cidFont = lookupDict(context, descendants.get(0));
  if (!cidFont) return null;

  const defaultObject = cidFont.get(PDFName.of('DW'));
  const defaultWidth =
    defaultObject instanceof PDFNumber ? defaultObject.asNumber() : 1000;
  const widths = new Map<number, number>();
  const widthsRef = cidFont.get(PDFName.of('W'));
  const array = widthsRef instanceof PDFRef ? context.lookup(widthsRef) : widthsRef;
  if (array instanceof PDFArray) {
    let i = 0;
    while (i + 1 < array.size()) {
      const first = array.lookup(i);
      const second = array.lookup(i + 1);
      if (!(first instanceof PDFNumber)) break;
      if (second instanceof PDFArray) {
        for (let j = 0; j < second.size(); j += 1) {
          const width = second.lookup(j);
          if (width instanceof PDFNumber) {
            widths.set(first.asNumber() + j, width.asNumber());
          }
        }
        i += 2;
      } else if (second instanceof PDFNumber) {
        const width = array.lookup(i + 2);
        if (!(width instanceof PDFNumber)) break;
        for (let code = first.asNumber(); code <= second.asNumber(); code += 1) {
          widths.set(code, width.asNumber());
        }
        i += 3;
      } else {
        break;
      }
    }
  }
  return (code) => widths.get(code) ?? defaultWidth;
}

class TextLayerReader {
  private readonly fontCache = new Map<PDFDict, FontInfo>();

  constructor(private readonly context: PDFContext) {}

  fontsOf(resources: PDFDict | undefined): FontTable {
    const table: FontTable = new Map();
    const fonts = lookupDict(this.context, resources?.get(PDFName.of('Font')));
    if (!fonts) return table;

    for (const [name, value] of fonts.entries()) {
      const dict = lookupDict(this.context, value);
      if (!dict) continue;
      let info = this.fontCache.get(dict);
      if (!info) {
        const toUnicode = lookupStream(
          this.context,
          dict.get(PDFName.of('ToUnicode')),
        );
        info = {
          baseFont: nameOf(dict, 'BaseFont').replace(/^\//, '') || name.asString(),
          bytesPerCode: nameOf(dict, 'Subtype') === '/Type0' ? 2 : 1,
          toUnicode: toUnicode ? parseToUnicodeCMap(streamText(toUnicode)) : null,
          widthOf: cidWidths(this.context, dict),
        };
        this.fontCache.set(dict, info);
      }
      table.set(name.asString(), info);
    }
    return table;
  }

  /** Form XObjects of a resource dictionary, keyed by resource name. */
  formsOf(resources: PDFDict | undefined): Map<string, PDFRawStream> {
    const forms = new Map<string, PDFRawStream>();
    const xobjects = lookupDict(
      this.context,
      resources?.get(PDFName.of('XObject')),
    );
    if (!xobjects) return forms;
    for (const [name, value] of xobjects.entries()) {
      const stream = lookupStream(this.context, value);
      if (stream && nameOf(stream.dict, 'Subtype') === '/Form') {
        forms.set(name.asString(), stream);
      }
    }
    return forms;
  }

  resourcesOf(stream: PDFRawStream, inherited: PDFDict | undefined) {
    return (
      lookupDict(this.context, stream.dict.get(PDFName.of('Resources'))) ??
      inherited
    );
  }
}

function glyphCodes(token: ContentToken, font: FontInfo | undefined): number[] {
  const bytes = stringTokenBytes(token);
  if (!font || font.bytesPerCode === 1) return bytes;
  const codes: number[] = [];
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    codes.push((bytes[i] << 8) | bytes[i + 1]);
  }
  return codes;
}

function shownStrings(operation: ContentOperation): ContentToken[] {
  return operation.operands.filter(
    (token) => token.type === 'hex' || token.type === 'string',
  );
}

const SHOW_OPERATORS = new Set(['Tj', 'TJ', "'", '"']);

type ExtractState = {
  out: string[];
  unmapped: UnmappedGlyph[];
  fontsWithoutToUnicode: Set<string>;
  lineY: number | null;
};

function extractFromStream(
  reader: TextLayerReader,
  source: string,
  resources: PDFDict | undefined,
  state: ExtractState,
  depth: number,
): void {
  const fonts = reader.fontsOf(resources);
  const forms = reader.formsOf(resources);
  let font: FontInfo | undefined;
  let fontName = '';
  // One entry per open marked-content sequence: true when it has ActualText.
  const marked: boolean[] = [];
  let y = 0;
  // ActualText waits for its first glyph so it lands on that glyph's line.
  let pendingActualText: string | null = null;

  const breakLineIfMoved = () => {
    if (state.lineY !== null && Math.abs(state.lineY - y) > 0.01) {
      state.out.push('\n');
    }
    state.lineY = y;
  };

  for (const operation of parseContentOperations(source)) {
    switch (operation.operator) {
      case 'Tf': {
        fontName = operation.operands[0]?.raw ?? '';
        font = fonts.get(fontName);
        break;
      }
      case 'BMC':
      case 'BDC': {
        const actualText =
          operation.operator === 'BDC' ? actualTextOfOperation(operation) : null;
        if (actualText !== null && !marked.includes(true)) {
          pendingActualText = actualText;
        }
        marked.push(actualText !== null);
        break;
      }
      case 'EMC':
        marked.pop();
        if (pendingActualText !== null && !marked.includes(true)) {
          state.out.push(pendingActualText);
          pendingActualText = null;
        }
        break;
      case 'Tm':
        y = Number(operation.operands[5]?.raw ?? 0);
        break;
      case 'Td':
      case 'TD':
        y += Number(operation.operands[1]?.raw ?? 0);
        break;
      case 'T*':
        y += 1;
        break;
      case 'Do': {
        const form = forms.get(operation.operands[0]?.raw ?? '');
        if (form && depth < MAX_FORM_DEPTH) {
          extractFromStream(
            reader,
            streamText(form),
            reader.resourcesOf(form, resources),
            state,
            depth + 1,
          );
        }
        break;
      }
      default: {
        if (!SHOW_OPERATORS.has(operation.operator)) break;
        if (marked.includes(true)) {
          if (pendingActualText !== null) {
            breakLineIfMoved();
            state.out.push(pendingActualText);
            pendingActualText = null;
          }
          break;
        }
        breakLineIfMoved();
        if (!font?.toUnicode) {
          state.fontsWithoutToUnicode.add(font?.baseFont ?? fontName);
        }
        for (const token of shownStrings(operation)) {
          for (const code of glyphCodes(token, font)) {
            const text = font?.toUnicode?.get(code);
            if (text === undefined) {
              state.unmapped.push({ font: font?.baseFont ?? fontName, code });
            } else {
              state.out.push(text);
            }
          }
        }
      }
    }
  }
}

function pageContentStreams(
  context: PDFContext,
  contents: PDFObject | undefined,
): PDFRawStream[] {
  const resolved = contents instanceof PDFRef ? context.lookup(contents) : contents;
  if (resolved instanceof PDFRawStream) return [resolved];
  if (resolved instanceof PDFArray) {
    const streams: PDFRawStream[] = [];
    for (let i = 0; i < resolved.size(); i += 1) {
      const stream = lookupStream(context, resolved.get(i));
      if (stream) streams.push(stream);
    }
    return streams;
  }
  return [];
}

/**
 * Read the PDF's native text layer the way a conforming extractor does:
 * ActualText replaces the glyphs it spans, everything else goes through the
 * font's ToUnicode CMap.
 */
export function extractTextLayer(document: PDFDocument): ExtractedTextLayer {
  const { context } = document;
  const reader = new TextLayerReader(context);
  const unmapped: UnmappedGlyph[] = [];
  const fontsWithoutToUnicode = new Set<string>();
  const pageTexts: string[] = [];

  for (const page of document.getPages()) {
    const state: ExtractState = {
      out: [],
      unmapped,
      fontsWithoutToUnicode,
      lineY: null,
    };
    const source = pageContentStreams(
      context,
      page.node.get(PDFName.of('Contents')),
    )
      .map(streamText)
      .join('\n');
    extractFromStream(reader, source, page.node.Resources(), state, 0);
    pageTexts.push(state.out.join(''));
  }

  return {
    text: pageTexts.join('\f'),
    pageTexts,
    pageCount: pageTexts.length,
    unmappedGlyphs: unmapped,
    fontsWithoutToUnicode: [...fontsWithoutToUnicode],
  };
}

type GlyphUnit = {
  /** Unicode of the glyph(s) per ToUnicode; null when unmapped. */
  text: string | null;
  /** The string operand exactly as written, e.g. `<0042>`. */
  raw: string;
  start: number;
  end: number;
  /** Horizontal pen position, relative to the enclosing text object. */
  x: number;
  /** Advance in the same units as `x`; null when the font's widths are unknown. */
  width: number | null;
  /** Drawn in text rendering mode 3 (no ink). */
  invisible?: boolean;
};

type WordAtom = {
  text: string;
  units: GlyphUnit[];
  span?: { open: ContentOperation; close: ContentOperation };
};

type WordSegment = { units: GlyphUnit[]; actualText: string | null };

type Edit = { start: number; end: number; replacement: string };

const EPSILON = 1e-3;

function isOneToOne(units: GlyphUnit[], text: string): boolean {
  return (
    units.every((unit) => unit.text !== null) &&
    units.map((unit) => unit.text).join('') === text
  );
}

/** Index of the unit whose right edge is furthest right (the last one on ties). */
function rightmostUnit(units: GlyphUnit[]): number {
  const lastIndex = units.length - 1;
  if (units.some((unit) => unit.width === null)) return lastIndex;
  const edge = (unit: GlyphUnit) => unit.x + (unit.width ?? 0);
  let best = lastIndex;
  units.forEach((unit, index) => {
    if (edge(unit) > edge(units[best]) + EPSILON) best = index;
  });
  return best;
}

/**
 * Adjust one of Chromium's per-cluster ActualText spans so the two common
 * extractors read it the same way. Returns null when it is fine as written.
 *
 * - MuPDF 1.26 emits a trailing glyph twice when that glyph's own Unicode
 *   equals the end of the ActualText (`श्री` drawn as [श्र-ligature, ी] reads
 *   `श्रीी`), unless every glyph already matches in order. Such trailing glyphs
 *   are moved out of the span; they map 1:1 on their own.
 * - Poppler treats a span as one box from its first-drawn glyph to the end of
 *   its last-drawn glyph. When that last glyph is a zero-advance mark sitting
 *   mid-consonant (`कु`, `र्क`), the box stops short and Poppler prints a space
 *   after it (`कु र्ला`). An inkless copy of that mark at the cluster's true
 *   right edge closes the box; ActualText-aware readers never see it.
 */
function adjustCluster(atom: WordAtom): WordSegment[] | null {
  const units = atom.units.slice();
  let text = atom.text;
  const peeled: GlyphUnit[] = [];

  for (;;) {
    const last = units[units.length - 1];
    if (
      units.length < 2 ||
      isOneToOne(units, text) ||
      !last.text ||
      !text.endsWith(last.text) ||
      text.length <= last.text.length
    ) {
      break;
    }
    units.pop();
    peeled.unshift(last);
    text = text.slice(0, -last.text.length);
  }

  let marker: GlyphUnit | null = null;
  const rightmost = rightmostUnit(units);
  if (rightmost !== units.length - 1) {
    const oneToOne = isOneToOne(units, text);
    // The marker becomes the span's last glyph, so it must not itself equal
    // the end of the ActualText (see the MuPDF note) unless all glyphs match.
    const mark = units.find(
      (unit) =>
        unit.width !== null &&
        unit.width < EPSILON &&
        (oneToOne || !(unit.text && text.endsWith(unit.text))),
    );
    if (mark) {
      const edge = units[rightmost];
      marker = { ...mark, x: edge.x + (edge.width ?? 0), invisible: true };
    }
  }

  if (peeled.length === 0 && !marker) return null;
  const plain = !marker && units.length === 1 && units[0].text === text;
  return [
    { units: marker ? [...units, marker] : units, actualText: plain ? null : text },
    ...peeled.map((unit) => ({ units: [unit], actualText: null })),
  ];
}

function formatNumber(value: number): string {
  const fixed = value.toFixed(6).replace(/\.?0+$/, '');
  return fixed === '-0' || fixed === '' ? '0' : fixed;
}

/** Operators for a word's segments, leaving the pen where the original did. */
function writeSegments(segments: WordSegment[], original: GlyphUnit[]): string {
  let pen = original[0].x;
  let out = '';
  for (const segment of segments) {
    if (segment.actualText !== null) {
      out += `/Span<</ActualText ${encodePdfTextString(segment.actualText)} >> BDC\n`;
    }
    for (const unit of segment.units) {
      if (Math.abs(unit.x - pen) > 1e-7) {
        out += `${formatNumber(unit.x - pen)} 0 Td `;
        pen = unit.x;
      }
      out += unit.invisible
        ? `3 Tr ${unit.raw} Tj 0 Tr\n`
        : `${unit.raw} Tj\n`;
    }
    if (segment.actualText !== null) out += 'EMC\n';
  }
  const restore = original[original.length - 1].x - pen;
  if (Math.abs(restore) > 1e-7) out += `${formatNumber(restore)} 0 Td\n`;
  return out;
}

/**
 * Rewrite the words whose ActualText clusters need `adjustCluster`; everything
 * else in the stream is left byte-for-byte as Chromium wrote it.
 */
function consolidateStream(source: string, fonts: FontTable): string | null {
  let operations: ContentOperation[];
  try {
    operations = parseContentOperations(source);
  } catch (error) {
    if (error instanceof UnsupportedContentStreamError) return null;
    throw error;
  }

  const edits: Edit[] = [];
  let inText = false;
  let depth = 0;
  let font: FontInfo | undefined;
  let fontSize = 0;
  let x = 0;
  let word: WordAtom[] = [];
  // A word is only rewritten when nothing but glyphs, horizontal moves and
  // span markers lies between its first and last glyph.
  let foreignSinceLastGlyph = false;
  let wordIsRewritable = true;
  let openSpan: {
    open: ContentOperation;
    text: string | null;
    units: GlyphUnit[];
  } | null = null;

  const hasGlyphs = () =>
    word.length > 0 || (openSpan !== null && openSpan.units.length > 0);

  const unitOf = (operation: ContentOperation): GlyphUnit => {
    if (foreignSinceLastGlyph && hasGlyphs()) wordIsRewritable = false;
    foreignSinceLastGlyph = false;
    const strings = shownStrings(operation);
    let text: string | null = operation.operator === 'Tj' ? '' : null;
    let width: number | null = font?.widthOf ? 0 : null;
    for (const token of strings) {
      for (const code of glyphCodes(token, font)) {
        const mapped = font?.toUnicode?.get(code);
        text = mapped === undefined || text === null ? null : text + mapped;
        if (width !== null && font?.widthOf) {
          width += (font.widthOf(code) * fontSize) / 1000;
        }
      }
    }
    if (operation.operator !== 'Tj' || strings.length !== 1) {
      wordIsRewritable = false;
    }
    return {
      text,
      raw: strings[0]?.raw ?? '',
      start: operation.start,
      end: operation.end,
      x,
      width,
    };
  };

  const flush = () => {
    const atoms = word;
    const rewritable = wordIsRewritable;
    word = [];
    wordIsRewritable = true;
    foreignSinceLastGlyph = false;
    if (!rewritable || !atoms.some((atom) => atom.span)) return;
    if (RTL_PATTERN.test(atoms.map((atom) => atom.text).join(''))) return;
    const units = atoms.flatMap((atom) => atom.units);
    if (units.length === 0) return;

    let changed = false;
    const segments = atoms.flatMap((atom): WordSegment[] => {
      const adjusted = atom.span ? adjustCluster(atom) : null;
      if (adjusted) {
        changed = true;
        return adjusted;
      }
      return [{ units: atom.units, actualText: atom.span ? atom.text : null }];
    });
    if (!changed) return;

    const first = atoms[0];
    const last = atoms[atoms.length - 1];
    if (first.span) {
      edits.push({
        start: first.span.open.start,
        end: first.span.open.end,
        replacement: '',
      });
    }
    if (last.span) {
      edits.push({
        start: last.span.close.start,
        end: last.span.close.end,
        replacement: '',
      });
    }
    edits.push({
      start: units[0].start,
      end: units[units.length - 1].end,
      replacement: writeSegments(segments, units).trimEnd(),
    });
  };

  for (const operation of operations) {
    const { operator } = operation;
    if (operator === 'BT') {
      inText = true;
      depth = 0;
      x = 0;
      word = [];
      wordIsRewritable = true;
      foreignSinceLastGlyph = false;
      openSpan = null;
      continue;
    }
    if (operator === 'Tf') {
      font = fonts.get(operation.operands[0]?.raw ?? '');
      fontSize = Number(operation.operands[1]?.raw ?? 0);
      if (inText) foreignSinceLastGlyph = true;
      continue;
    }
    if (!inText) continue;

    if (operator === 'ET') {
      if (depth !== 0) return null;
      flush();
      inText = false;
    } else if (operator === 'BDC' || operator === 'BMC') {
      if (depth === 0) {
        const text =
          operator === 'BDC' && operation.operands[0]?.raw === '/Span'
            ? actualTextOfOperation(operation)
            : null;
        if (text === null) flush();
        openSpan = { open: operation, text, units: [] };
      } else {
        foreignSinceLastGlyph = true;
      }
      depth += 1;
    } else if (operator === 'EMC') {
      depth -= 1;
      if (depth < 0) return null;
      if (depth > 0) {
        foreignSinceLastGlyph = true;
      } else if (openSpan) {
        const { open, text, units } = openSpan;
        openSpan = null;
        if (text === null || text === '' || /\s/.test(text)) {
          flush();
        } else {
          word.push({ text, units, span: { open, close: operation } });
        }
      }
    } else if (SHOW_OPERATORS.has(operator)) {
      const unit = unitOf(operation);
      if (depth > 0) {
        openSpan?.units.push(unit);
      } else if (unit.text === null || unit.text === '' || /\s/.test(unit.text)) {
        flush();
      } else {
        word.push({ text: unit.text, units: [unit] });
      }
    } else if (
      operator === 'Td' &&
      Number(operation.operands[1]?.raw ?? 0) === 0
    ) {
      x += Number(operation.operands[0]?.raw ?? 0);
    } else if (depth === 0) {
      // Any other operator between glyphs ends the word (new line, colour…).
      flush();
    } else {
      foreignSinceLastGlyph = true;
    }
  }

  if (edits.length === 0) return null;
  // Apply back to front; at equal offsets delete first, then insert there.
  const ordered = edits
    .map((edit, index) => ({ ...edit, index }))
    .sort(
      (a, b) =>
        b.start - a.start ||
        (b.end - b.start) - (a.end - a.start) ||
        b.index - a.index,
    );
  let next = source;
  for (const edit of ordered) {
    next = next.slice(0, edit.start) + edit.replacement + next.slice(edit.end);
  }
  return next;
}

const STREAM_ENCODING_KEYS = new Set(['/Length', '/Filter', '/DecodeParms']);

/** Rewrite every page / form content stream in place. Returns streams changed. */
export function consolidateActualTextSpans(document: PDFDocument): number {
  const { context } = document;
  const reader = new TextLayerReader(context);
  const seen = new Set<PDFRawStream>();
  let changed = 0;

  const rewrite = (
    ref: PDFObject | undefined,
    resources: PDFDict | undefined,
    depth: number,
  ) => {
    const stream = lookupStream(context, ref);
    if (!stream || seen.has(stream)) return;
    seen.add(stream);

    for (const [, form] of reader.formsOf(resources)) {
      if (depth >= MAX_FORM_DEPTH) break;
      const formRef = context.getObjectRef(form);
      rewrite(formRef ?? form, reader.resourcesOf(form, resources), depth + 1);
    }

    if (!(ref instanceof PDFRef)) return;
    const next = consolidateStream(streamText(stream), reader.fontsOf(resources));
    if (next === null) return;
    const replacement = context.flateStream(Buffer.from(next, 'latin1'));
    for (const [key, value] of stream.dict.entries()) {
      if (!STREAM_ENCODING_KEYS.has(key.asString())) {
        replacement.dict.set(key, value);
      }
    }
    context.assign(ref, replacement);
    changed += 1;
  };

  for (const page of document.getPages()) {
    const contents = page.node.get(PDFName.of('Contents'));
    // Split content arrays may cut a word across streams; leave those alone.
    if (contents instanceof PDFRef) {
      rewrite(contents, page.node.Resources(), 0);
    }
  }

  return changed;
}
