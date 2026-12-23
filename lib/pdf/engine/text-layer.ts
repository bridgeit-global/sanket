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
  /** Present when cluster glyphs can be added to the font (see `ClusterFont`). */
  clusters: ClusterFont | null;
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

function descendantFont(context: PDFContext, font: PDFDict): PDFDict | undefined {
  if (nameOf(font, 'Subtype') !== '/Type0') return undefined;
  const value = font.get(PDFName.of('DescendantFonts'));
  const descendants = value instanceof PDFRef ? context.lookup(value) : value;
  if (!(descendants instanceof PDFArray) || descendants.size() === 0) {
    return undefined;
  }
  return lookupDict(context, descendants.get(0));
}

/** A cluster glyph placed relative to the cluster's origin, in font units. */
type GlyphPlacement = { glyph: number; dx: number; dy: number };

type GlyphOutline = {
  blank: boolean;
  bounds: [number, number, number, number];
  points: number;
  contours: number;
  depth: number;
};

const TABLES_TIED_TO_GLYPH_COUNT = ['CFF ', 'CFF2', 'gvar', 'vmtx'];
/** Optional low-resolution screen metrics per glyph; dropped, since PDF readers ignore them. */
const DEVICE_METRIC_TABLES = ['hdmx', 'LTSH', 'VDMX'];

/**
 * An embedded TrueType program that composite glyphs can be appended to.
 * Only what that needs is parsed: `glyf`/`loca` outlines, `hmtx` advances and
 * the `maxp` limits a new composite may raise.
 */
const NONSPACING_MARK = /\p{Mn}/u;

class TrueTypeProgram {
  readonly glyphCount: number;
  readonly unitsPerEm: number;
  private readonly glyf: Uint8Array;
  private readonly offsets: number[] = [];
  private readonly advances: number[] = [];
  private readonly bearings: number[] = [];
  private readonly outlines = new Map<number, GlyphOutline>();
  private readonly added: Uint8Array[] = [];
  private maxElements = 0;
  private maxDepth = 0;
  private maxPoints = 0;
  private maxContours = 0;

  private constructor(private readonly tables: Map<string, Uint8Array>) {
    const view = (tag: string) => {
      const table = tables.get(tag) as Uint8Array;
      return new DataView(table.buffer, table.byteOffset, table.byteLength);
    };
    const head = view('head');
    const maxp = view('maxp');
    const loca = view('loca');
    const hmtx = view('hmtx');
    this.glyf = tables.get('glyf') as Uint8Array;
    this.unitsPerEm = head.getUint16(18);
    this.glyphCount = maxp.getUint16(4);
    const long = head.getInt16(50) === 1;
    for (let glyph = 0; glyph <= this.glyphCount; glyph += 1) {
      this.offsets.push(
        long ? loca.getUint32(glyph * 4) : loca.getUint16(glyph * 2) * 2,
      );
    }
    const metrics = view('hhea').getUint16(34);
    for (let glyph = 0; glyph < this.glyphCount; glyph += 1) {
      const full = Math.min(glyph, metrics - 1);
      this.advances.push(hmtx.getUint16(full * 4));
      this.bearings.push(
        glyph < metrics
          ? hmtx.getInt16(glyph * 4 + 2)
          : hmtx.getInt16(metrics * 4 + (glyph - metrics) * 2),
      );
    }
  }

  static parse(bytes: Uint8Array): TrueTypeProgram | null {
    if (bytes.length < 12) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (view.getUint32(0) !== 0x00010000 && view.getUint32(0) !== 0x74727565) {
      return null;
    }
    const tables = new Map<string, Uint8Array>();
    const count = view.getUint16(4);
    for (let i = 0; i < count; i += 1) {
      const record = 12 + i * 16;
      if (record + 16 > bytes.length) return null;
      const offset = view.getUint32(record + 8);
      const length = view.getUint32(record + 12);
      if (offset + length > bytes.length) return null;
      tables.set(
        String.fromCharCode(...bytes.subarray(record, record + 4)),
        bytes.subarray(offset, offset + length),
      );
    }
    for (const tag of ['glyf', 'loca', 'head', 'hhea', 'hmtx', 'maxp']) {
      if (!tables.has(tag)) return null;
    }
    for (const tag of DEVICE_METRIC_TABLES) tables.delete(tag);
    if (TABLES_TIED_TO_GLYPH_COUNT.some((tag) => tables.has(tag))) return null;
    const size = (tag: string) => (tables.get(tag) as Uint8Array).length;
    if (size('head') < 54 || size('hhea') < 36 || size('maxp') < 32) return null;

    const maxp = tables.get('maxp') as Uint8Array;
    const glyphCount = (maxp[4] << 8) | maxp[5];
    const head = tables.get('head') as Uint8Array;
    const long = head[51] === 1;
    const hhea = tables.get('hhea') as Uint8Array;
    const metrics = (hhea[34] << 8) | hhea[35];
    if (glyphCount === 0 || metrics === 0 || metrics > glyphCount) return null;
    if (size('loca') < (glyphCount + 1) * (long ? 4 : 2)) return null;
    if (size('hmtx') < metrics * 4 + (glyphCount - metrics) * 2) return null;

    const program = new TrueTypeProgram(tables);
    if (program.offsets[glyphCount] > size('glyf')) return null;
    return program;
  }

  /** Advance of a glyph in font units. */
  advanceOf(glyph: number): number {
    return this.advances[glyph] ?? 0;
  }

  outline(glyph: number, guard = 0): GlyphOutline {
    const known = this.outlines.get(glyph);
    if (known) return known;
    const empty: GlyphOutline = {
      blank: true,
      bounds: [0, 0, 0, 0],
      points: 0,
      contours: 0,
      depth: 0,
    };
    const start = this.offsets[glyph];
    const end = this.offsets[glyph + 1];
    if (glyph >= this.glyphCount || end - start < 10 || guard > 16) {
      this.outlines.set(glyph, empty);
      return empty;
    }
    const view = new DataView(
      this.glyf.buffer,
      this.glyf.byteOffset + start,
      end - start,
    );
    const contours = view.getInt16(0);
    const outline: GlyphOutline = {
      blank: false,
      bounds: [view.getInt16(2), view.getInt16(4), view.getInt16(6), view.getInt16(8)],
      points: 0,
      contours: Math.max(contours, 0),
      depth: 0,
    };
    if (contours > 0) {
      outline.points = view.getUint16(10 + (contours - 1) * 2) + 1;
    } else if (contours < 0) {
      // Composite: add up its components.
      let at = 10;
      let more = true;
      while (more && at + 4 <= view.byteLength) {
        const flags = view.getUint16(at);
        const part = this.outline(view.getUint16(at + 2), guard + 1);
        outline.points += part.points;
        outline.contours += part.contours;
        outline.depth = Math.max(outline.depth, part.depth + 1);
        at += 4 + (flags & 0x0001 ? 4 : 2);
        if (flags & 0x0008) at += 2;
        else if (flags & 0x0040) at += 4;
        else if (flags & 0x0080) at += 8;
        more = (flags & 0x0020) !== 0;
      }
    }
    this.outlines.set(glyph, outline);
    return outline;
  }

  /** Append a glyph with no outline and no advance; returns its glyph id. */
  addBlank(): number | null {
    const glyph = this.glyphCount + this.added.length;
    if (glyph > 0xffff) return null;
    this.added.push(new Uint8Array(0));
    this.advances.push(0);
    this.bearings.push(0);
    this.outlines.set(glyph, {
      blank: true,
      bounds: [0, 0, 0, 0],
      points: 0,
      contours: 0,
      depth: 0,
    });
    return glyph;
  }

  /**
   * Append a glyph that draws `parts` together, slanted by `shear` (x moves by
   * `shear` × y, as synthetic italics do); returns its glyph id.
   */
  addComposite(
    parts: GlyphPlacement[],
    advance: number,
    shear = 0,
  ): number | null {
    const glyph = this.glyphCount + this.added.length;
    if (glyph > 0xffff || parts.length === 0 || Math.abs(shear) >= 2) return null;
    const slanted = shear !== 0;
    const bounds = [Infinity, Infinity, -Infinity, -Infinity];
    const placed: GlyphPlacement[] = [];
    let points = 0;
    let contours = 0;
    let depth = 0;
    for (const part of parts) {
      const outline = this.outline(part.glyph);
      if (outline.blank) return null;
      const [xMin, yMin, xMax, yMax] = outline.bounds;
      // Slant the outline box; the result still encloses the slanted outline.
      const lowShift = shear * (part.dy + yMin);
      const highShift = shear * (part.dy + yMax);
      const dx = Math.round(part.dx + shear * part.dy);
      bounds[0] = Math.min(bounds[0], Math.floor(part.dx + xMin + Math.min(lowShift, highShift)));
      bounds[1] = Math.min(bounds[1], yMin + part.dy);
      bounds[2] = Math.max(bounds[2], Math.ceil(part.dx + xMax + Math.max(lowShift, highShift)));
      bounds[3] = Math.max(bounds[3], yMax + part.dy);
      placed.push({ glyph: part.glyph, dx, dy: part.dy });
      points += outline.points;
      contours += outline.contours;
      depth = Math.max(depth, outline.depth + 1);
    }
    if (
      bounds.some((value) => Math.abs(value) > 0x7fff) ||
      placed.some((part) => Math.abs(part.dx) > 0x7fff || Math.abs(part.dy) > 0x7fff)
    ) {
      return null;
    }

    const size = slanted ? 16 : 8;
    const data = new Uint8Array(10 + placed.length * size);
    const view = new DataView(data.buffer);
    view.setInt16(0, -1);
    bounds.forEach((value, index) => view.setInt16(2 + index * 2, value));
    placed.forEach((part, index) => {
      const at = 10 + index * size;
      // Word-sized x/y offsets that the transform does not scale; components
      // overlap; a 2×2 transform follows when slanted.
      let flags = 0x0001 | 0x0002 | 0x1000;
      if (index + 1 < placed.length) flags |= 0x0020;
      if (index === 0) flags |= 0x0400;
      if (slanted) flags |= 0x0080;
      view.setUint16(at, flags);
      view.setUint16(at + 2, part.glyph);
      view.setInt16(at + 4, part.dx);
      view.setInt16(at + 6, part.dy);
      if (slanted) {
        // F2Dot14: x' = x + shear·y, y' = y.
        view.setInt16(at + 8, 0x4000);
        view.setInt16(at + 10, 0);
        view.setInt16(at + 12, Math.round(shear * 0x4000));
        view.setInt16(at + 14, 0x4000);
      }
    });

    this.added.push(data);
    this.advances.push(advance);
    this.bearings.push(bounds[0]);
    this.outlines.set(glyph, {
      blank: false,
      bounds: bounds as [number, number, number, number],
      points,
      contours,
      depth,
    });
    this.maxElements = Math.max(this.maxElements, placed.length);
    this.maxDepth = Math.max(this.maxDepth, depth);
    this.maxPoints = Math.max(this.maxPoints, points);
    this.maxContours = Math.max(this.maxContours, contours);
    return glyph;
  }

  get changed(): boolean {
    return this.added.length > 0;
  }

  /** The font program with the added glyphs, as a complete sfnt file. */
  serialize(): Uint8Array {
    const total = this.glyphCount + this.added.length;
    const pad4 = (length: number) => (length + 3) & ~3;

    const oldLength = pad4(this.offsets[this.glyphCount]);
    const glyf = new Uint8Array(
      oldLength + this.added.reduce((sum, data) => sum + pad4(data.length), 0),
    );
    glyf.set(this.glyf.subarray(0, this.offsets[this.glyphCount]));
    const loca = new Uint8Array((total + 1) * 4);
    const locaView = new DataView(loca.buffer);
    this.offsets.forEach((offset, glyph) => locaView.setUint32(glyph * 4, offset));
    let at = oldLength;
    locaView.setUint32(this.glyphCount * 4, at);
    this.added.forEach((data, index) => {
      glyf.set(data, at);
      at += pad4(data.length);
      locaView.setUint32((this.glyphCount + index + 1) * 4, at);
    });

    const hmtx = new Uint8Array(total * 4);
    const hmtxView = new DataView(hmtx.buffer);
    for (let glyph = 0; glyph < total; glyph += 1) {
      hmtxView.setUint16(glyph * 4, this.advances[glyph]);
      hmtxView.setInt16(glyph * 4 + 2, this.bearings[glyph]);
    }

    const copy = (tag: string) => {
      const bytes = (this.tables.get(tag) as Uint8Array).slice();
      return { bytes, view: new DataView(bytes.buffer) };
    };
    const head = copy('head');
    head.view.setUint32(8, 0);
    head.view.setInt16(50, 1);
    const hhea = copy('hhea');
    hhea.view.setUint16(34, total);
    hhea.view.setUint16(
      10,
      Math.max(hhea.view.getUint16(10), ...this.advances.slice(this.glyphCount)),
    );
    const maxp = copy('maxp');
    maxp.view.setUint16(4, total);
    const raise = (offset: number, value: number) =>
      maxp.view.setUint16(offset, Math.max(maxp.view.getUint16(offset), value));
    raise(10, this.maxPoints);
    raise(12, this.maxContours);
    raise(28, this.maxElements);
    raise(30, this.maxDepth);

    const tables = new Map(this.tables);
    tables.set('glyf', glyf);
    tables.set('loca', loca);
    tables.set('hmtx', hmtx);
    tables.set('head', head.bytes);
    tables.set('hhea', hhea.bytes);
    tables.set('maxp', maxp.bytes);
    const post = tables.get('post');
    if (post && post.length >= 32 && !(post[0] === 0 && post[1] === 3)) {
      // Glyph names would no longer cover every glyph: switch to "no names".
      const trimmed = post.slice(0, 32);
      trimmed.set([0, 3, 0, 0]);
      tables.set('post', trimmed);
    }

    const tags = [...tables.keys()].sort();
    const headerLength = 12 + tags.length * 16;
    const length =
      headerLength + tags.reduce((sum, tag) => sum + pad4(tables.get(tag)!.length), 0);
    const out = new Uint8Array(length);
    const view = new DataView(out.buffer);
    const checksum = (bytes: Uint8Array) => {
      let sum = 0;
      for (let i = 0; i < bytes.length; i += 4) {
        sum =
          (sum +
            (((bytes[i] << 24) |
              ((bytes[i + 1] ?? 0) << 16) |
              ((bytes[i + 2] ?? 0) << 8) |
              (bytes[i + 3] ?? 0)) >>>
              0)) >>>
          0;
      }
      return sum;
    };
    const entrySelector = Math.floor(Math.log2(tags.length));
    view.setUint32(0, 0x00010000);
    view.setUint16(4, tags.length);
    view.setUint16(6, 2 ** entrySelector * 16);
    view.setUint16(8, entrySelector);
    view.setUint16(10, tags.length * 16 - 2 ** entrySelector * 16);
    let offset = headerLength;
    let headOffset = 0;
    tags.forEach((tag, index) => {
      const bytes = tables.get(tag) as Uint8Array;
      const record = 12 + index * 16;
      for (let i = 0; i < 4; i += 1) out[record + i] = tag.charCodeAt(i);
      view.setUint32(record + 4, checksum(bytes));
      view.setUint32(record + 8, offset);
      view.setUint32(record + 12, bytes.length);
      out.set(bytes, offset);
      if (tag === 'head') headOffset = offset;
      offset += pad4(bytes.length);
    });
    view.setUint32(headOffset + 8, (0xb1b0afba - checksum(out)) >>> 0);
    return out;
  }
}

function toUnicodeCMap(map: Map<number, string>): string {
  const hex = (value: number) => value.toString(16).toUpperCase().padStart(4, '0');
  const entries = [...map.entries()]
    .filter(([, text]) => text.length > 0)
    .sort((a, b) => a[0] - b[0])
    .map(([code, text]) => {
      let target = '';
      for (let i = 0; i < text.length; i += 1) target += hex(text.charCodeAt(i));
      return `<${hex(code)}> <${target}>`;
    });
  const blocks: string[] = [];
  for (let i = 0; i < entries.length; i += 100) {
    const block = entries.slice(i, i + 100);
    blocks.push(`${block.length} beginbfchar\n${block.join('\n')}\nendbfchar`);
  }
  return [
    '/CIDInit /ProcSet findresource begin',
    '12 dict begin',
    'begincmap',
    '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
    '/CMapName /Adobe-Identity-UCS def',
    '/CMapType 2 def',
    '1 begincodespacerange',
    '<0000> <FFFF>',
    'endcodespacerange',
    ...blocks,
    'endcmap',
    'CMapName currentdict /CMap defineresource pop',
    'end',
    'end',
    '',
  ].join('\n');
}

/**
 * Gives a composite TrueType font one glyph per complex-script cluster.
 *
 * A cluster such as `र्कि` is drawn by Chromium as several glyphs out of
 * reading order, some with no advance and some with no Unicode mapping. Here
 * those glyphs become a single composite glyph in the embedded font, with the
 * cluster's advance — the same shape as an ordinary ligature.
 *
 * Its text is written the way every PDF reader expects combining marks: the
 * cluster glyph maps to the text before the first nonspacing mark, and a
 * zero-width blank glyph right after it carries the rest (`दै` → `द` + `ै`,
 * `क्ष` → `क` + `्ष`). pdf.js treats any glyph whose text contains a
 * nonspacing mark as having no width, so such text must sit on a glyph that
 * really has none.
 */
class ClusterFont {
  private readonly glyphs = new Map<string, number>();
  private readonly carriers = new Map<string, number>();
  private readonly addedWidths = new Map<number, number>();
  private toUnicodeChanged = false;

  private constructor(
    private readonly context: PDFContext,
    private readonly font: PDFDict,
    private readonly cidFont: PDFDict,
    private readonly descriptor: PDFDict,
    private readonly toUnicode: Map<number, string>,
    private readonly program: TrueTypeProgram,
  ) {}

  static for(
    context: PDFContext,
    font: PDFDict,
    toUnicode: Map<number, string> | null,
  ): ClusterFont | null {
    if (!toUnicode) return null;
    if (nameOf(font, 'Encoding') !== '/Identity-H') return null;
    const cidFont = descendantFont(context, font);
    if (!cidFont || nameOf(cidFont, 'Subtype') !== '/CIDFontType2') return null;
    const cidToGid = cidFont.get(PDFName.of('CIDToGIDMap'));
    if (cidToGid !== undefined && nameOf(cidFont, 'CIDToGIDMap') !== '/Identity') {
      return null;
    }
    const descriptor = lookupDict(context, cidFont.get(PDFName.of('FontDescriptor')));
    const file = lookupStream(context, descriptor?.get(PDFName.of('FontFile2')));
    if (!descriptor || !file) return null;
    const program = TrueTypeProgram.parse(decodePDFRawStream(file).decode());
    if (!program) return null;
    return new ClusterFont(context, font, cidFont, descriptor, toUnicode, program);
  }

  /** True for a glyph that draws nothing, such as Noto's `dummymark`. */
  isBlank(glyph: number): boolean {
    return this.program.outline(glyph).blank;
  }

  /** Zero-width blank glyph that maps to `text`. */
  private carrierFor(text: string): number | null {
    const existing = this.carriers.get(text);
    if (existing !== undefined) return existing;
    const glyph = this.program.addBlank();
    if (glyph === null) return null;
    this.carriers.set(text, glyph);
    this.addedWidths.set(glyph, 0);
    this.toUnicode.set(glyph, text);
    this.toUnicodeChanged = true;
    return glyph;
  }

  /**
   * Codes that draw `parts` (offsets in ems from the cluster origin) as one
   * glyph, advance by `advance` ems and read as `text`. `shear` slants the
   * outline as a synthetic italic does.
   */
  codesFor(
    parts: Array<{ glyph: number; dx: number; dy: number }>,
    advance: number,
    text: string,
    shear = 0,
  ): number[] | null {
    const { program } = this;
    const units = (ems: number) => Math.round(ems * program.unitsPerEm);
    const placed = parts.map((part) => ({
      glyph: part.glyph,
      dx: units(part.dx),
      dy: units(part.dy),
    }));
    if (text.length === 0 || placed.some((part) => part.glyph >= program.glyphCount)) {
      return null;
    }

    // Text from the first nonspacing mark on goes on a zero-width glyph.
    const mark = text.search(NONSPACING_MARK);
    const head = mark > 0 && units(advance) > 0 ? text.slice(0, mark) : text;
    const tail = text.slice(head.length);
    const carrier = tail ? this.carrierFor(tail) : null;
    if (tail && carrier === null) return null;
    const withCarrier = (code: number) => (carrier === null ? [code] : [code, carrier]);

    const [only] = placed;
    if (
      shear === 0 &&
      placed.length === 1 &&
      only.dx === 0 &&
      only.dy === 0 &&
      units(advance) === program.advanceOf(only.glyph)
    ) {
      const current = this.toUnicode.get(only.glyph);
      if (current === head) return withCarrier(only.glyph);
      if (current === undefined) {
        this.toUnicode.set(only.glyph, head);
        this.toUnicodeChanged = true;
        return withCarrier(only.glyph);
      }
    }

    const key = `${placed.map((part) => `${part.glyph}@${part.dx},${part.dy}`).join('+')}|${units(advance)}|${shear}|${head}`;
    let glyph = this.glyphs.get(key);
    if (glyph === undefined) {
      const added = program.addComposite(placed, units(advance), shear);
      if (added === null) return null;
      glyph = added;
      this.glyphs.set(key, glyph);
      this.addedWidths.set(glyph, (units(advance) * 1000) / program.unitsPerEm);
      this.toUnicode.set(glyph, head);
      this.toUnicodeChanged = true;
    }
    return withCarrier(glyph);
  }

  /** Write the new glyphs and mappings back into the PDF font. */
  finalize(): void {
    const { context } = this;
    if (this.program.changed) {
      const bytes = this.program.serialize();
      const file = context.flateStream(bytes);
      file.dict.set(PDFName.of('Length1'), PDFNumber.of(bytes.length));
      this.replace(this.descriptor, 'FontFile2', file);

      const widthsKey = PDFName.of('W');
      const current = this.cidFont.get(widthsKey);
      const resolved = current instanceof PDFRef ? context.lookup(current) : current;
      const widths = resolved instanceof PDFArray ? resolved : context.obj([]);
      if (!(resolved instanceof PDFArray)) this.cidFont.set(widthsKey, widths);
      for (const [glyph, width] of this.addedWidths) {
        widths.push(PDFNumber.of(glyph));
        widths.push(context.obj([width]));
      }
    }
    if (this.toUnicodeChanged) {
      this.replace(
        this.font,
        'ToUnicode',
        context.flateStream(Buffer.from(toUnicodeCMap(this.toUnicode), 'latin1')),
      );
    }
  }

  /** Put `stream` where `dict[key]` points, reusing its object number. */
  private replace(dict: PDFDict, key: string, stream: PDFRawStream): void {
    const current = dict.get(PDFName.of(key));
    if (current instanceof PDFRef) {
      this.context.assign(current, stream);
    } else {
      dict.set(PDFName.of(key), this.context.register(stream));
    }
  }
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
        const mapping = toUnicode
          ? parseToUnicodeCMap(streamText(toUnicode))
          : null;
        // Skia maps glyphs it has no character for to U+0000: not a mapping.
        for (const [code, text] of mapping ?? []) {
          if (/^[\u0000\uFFFD]*$/.test(text)) mapping?.delete(code);
        }
        const widthOf = cidWidths(this.context, dict);
        info = {
          baseFont: nameOf(dict, 'BaseFont').replace(/^\//, '') || name.asString(),
          bytesPerCode: nameOf(dict, 'Subtype') === '/Type0' ? 2 : 1,
          toUnicode: mapping,
          widthOf,
          clusters: ClusterFont.for(this.context, dict, mapping),
        };
        this.fontCache.set(dict, info);
      }
      table.set(name.asString(), info);
    }
    return table;
  }

  finalizeFonts(): void {
    for (const info of this.fontCache.values()) info.clusters?.finalize();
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
  /** Read every glyph through ToUnicode, as viewers without ActualText support do. */
  ignoreActualText: boolean;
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
          operation.operator === 'BDC' && !state.ignoreActualText
            ? actualTextOfOperation(operation)
            : null;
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
export function extractTextLayer(
  document: PDFDocument,
  options: { ignoreActualText?: boolean } = {},
): ExtractedTextLayer {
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
      ignoreActualText: options.ignoreActualText === true,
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

type Edit = { start: number; end: number; replacement: string };

type GlyphUnit = {
  code: number;
  /** Unicode of the glyph per ToUnicode; null when unmapped. */
  text: string | null;
  /** Where the glyph is drawn, relative to the text object's last `Tm`. */
  x: number;
  y: number;
  /** Advance in the same units as `x`. */
  width: number;
};

/** How a shown glyph can be drawn again with a different advance. */
type GlyphRecipe = {
  parts: Array<{ glyph: number; dx: number; dy: number }>;
  text: string;
};

/** One entry of a text object, in drawing order. */
type TextItem =
  | { kind: 'raw'; source: string }
  /** A `Tm`: positions that follow are relative to it. */
  | { kind: 'matrix'; source: string }
  | {
      kind: 'glyph';
      codes: number[];
      x: number;
      y: number;
      width: number;
      font: FontInfo;
      fontSize: number;
      shear: number;
      /** ActualText to wrap the codes in, when they include a mark carrier. */
      spanText: string | null;
      /** Absent for glyphs that must stay exactly as written. */
      recipe: GlyphRecipe | null;
    };

const EPSILON = 1e-3;
/** Positions are reproduced to this precision (text space units). */
const POSITION_TOLERANCE = 1e-6;
/** Kerning and tracking up to this many ems become part of a glyph's advance. */
const MAX_FOLDED_GAP_EMS = 0.3;
/** Operators that move the pen in ways the rewrite does not model. */
const UNMODELLED_TEXT_OPERATORS = new Set([
  'TJ', "'", '"', 'T*', 'TD', 'TL', 'Tc', 'Tw', 'Tz', 'Ts',
]);

function formatNumber(value: number): string {
  const fixed = value.toFixed(6).replace(/\.?0+$/, '');
  return fixed === '-0' || fixed === '' ? '0' : fixed;
}

function hexDigits(code: number): string {
  return code.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Glyph codes as one text object; inside an ActualText span when they are a
 * cluster glyph plus its mark carrier. Readers that honour ActualText
 * (Poppler, MuPDF, PDFium) take the span as a unit; the others read the two
 * glyphs, which spell the same text. One object per span matters: PDFium adds
 * a space after a span made of several.
 */
function showOperator(codes: number[], spanText: string | null): string {
  const show = `<${codes.map(hexDigits).join('')}> Tj`;
  return spanText !== null && codes.length > 1
    ? `/Span<</ActualText ${encodePdfTextString(spanText)} >> BDC ${show} EMC`
    : show;
}

/** Glyphs in reading order that already spell the cluster on their own. */
function readsAsWritten(units: GlyphUnit[], text: string): boolean {
  let pen = units[0].x;
  let spelled = '';
  for (const unit of units) {
    if (unit.text === null || unit.width < EPSILON) return false;
    if (Math.abs(unit.x - pen) > EPSILON || Math.abs(unit.y - units[0].y) > EPSILON) {
      return false;
    }
    pen = unit.x + unit.width;
    spelled += unit.text;
  }
  return spelled === text;
}

/**
 * Rewrite the text objects of one content stream so their glyphs read
 * correctly on their own; null if nothing needed changing.
 *
 * Each `BT … ET` is read into glyphs with absolute positions and written out
 * again: ActualText clusters become cluster glyphs, a slanted text matrix
 * (synthetic italic) moves into the glyph outlines, and small offsets between
 * glyphs (kerning, letter-spacing) become part of the preceding glyph's
 * advance. PDFKit cannot read slanted text and prints a space at every such
 * offset. Everything that is not a `Td` / `Tj` is copied through unchanged.
 */
function repairStream(source: string, fonts: FontTable): string | null {
  let operations: ContentOperation[];
  try {
    operations = parseContentOperations(source);
  } catch (error) {
    if (error instanceof UnsupportedContentStreamError) return null;
    throw error;
  }

  const edits: Edit[] = [];
  let font: FontInfo | undefined;
  let fontSize = 0;
  let inText = false;
  let depth = 0;
  let begin: ContentOperation | null = null;
  let items: TextItem[] = [];
  let supported = true;
  let changed = false;
  // Slant of the text matrix (x moves by `shear` × y).
  let shear = 0;
  // Text line origin and pen, relative to the text object's last `Tm`.
  const at = { lineX: 0, lineY: 0, pen: 0 };
  // Depth of open marked content whose glyphs must stay as written.
  let frozenDepth = 0;
  let open: {
    operation: ContentOperation;
    text: string;
    depth: number;
    inner: ContentOperation[];
  } | null = null;

  const textOf = (operation: ContentOperation) =>
    source.slice(operation.start, operation.end);

  /** The slant of a `Tm` and the same matrix without it; null if not slanted. */
  const slantOf = (operation: ContentOperation) => {
    const [a, b, c, d, e, f] = operation.operands.map((token) => Number(token.raw));
    if (operation.operands.length !== 6 || !(a > 0) || b !== 0 || !c || !d) return null;
    return {
      shear: c / a,
      upright: `${formatNumber(a)} 0 0 ${formatNumber(d)} ${formatNumber(e)} ${formatNumber(f)} Tm`,
    };
  };

  /** Codes that draw one glyph of the current font, re-made where needed. */
  const glyphItem = (code: number, frozen: boolean): TextItem | null => {
    if (!font?.widthOf) return null;
    const width = (font.widthOf(code) * fontSize) / 1000;
    const text = font.toUnicode?.get(code);
    const item: TextItem = {
      kind: 'glyph',
      codes: [code],
      x: at.pen,
      y: at.lineY,
      width,
      font,
      fontSize,
      shear,
      spanText: null,
      recipe: null,
    };
    const composable =
      !frozen &&
      text !== undefined &&
      fontSize !== 0 &&
      font.bytesPerCode === 2 &&
      font.clusters !== null &&
      !font.clusters.isBlank(code);
    if (!composable) {
      // A slanted matrix can only be dropped if every glyph can be slanted.
      const blank = font.clusters?.isBlank(code) === true;
      return shear !== 0 && !blank ? null : item;
    }
    item.recipe = { parts: [{ glyph: code, dx: 0, dy: 0 }], text };
    // An advancing glyph must not carry a nonspacing mark (see `ClusterFont`).
    const marked = width >= EPSILON && NONSPACING_MARK.test(text);
    if (shear !== 0 || marked) {
      const codes = font.clusters?.codesFor(item.recipe.parts, width / fontSize, text, shear);
      if (!codes) return shear !== 0 ? null : item;
      item.codes = codes;
      item.spanText = text;
      changed = true;
    }
    return item;
  };

  /** Read an operator of the text object into `items`. */
  const read = (operation: ContentOperation) => {
    const { operator } = operation;
    if (operator === 'Tf') {
      font = fonts.get(operation.operands[0]?.raw ?? '');
      fontSize = Number(operation.operands[1]?.raw ?? 0);
      items.push({ kind: 'raw', source: textOf(operation) });
    } else if (operator === 'Tm') {
      at.lineX = at.lineY = at.pen = 0;
      const slant = slantOf(operation);
      shear = slant?.shear ?? 0;
      if (slant) changed = true;
      items.push({ kind: 'matrix', source: slant?.upright ?? textOf(operation) });
    } else if (operator === 'Td') {
      at.lineX += Number(operation.operands[0]?.raw ?? 0);
      at.lineY += Number(operation.operands[1]?.raw ?? 0);
      at.pen = at.lineX;
    } else if (operator === 'Tj') {
      for (const token of shownStrings(operation)) {
        for (const code of glyphCodes(token, font)) {
          const item = glyphItem(code, frozenDepth > 0);
          if (!item || item.kind !== 'glyph') {
            supported = false;
            return;
          }
          items.push(item);
          at.pen += item.width;
        }
      }
    } else if (UNMODELLED_TEXT_OPERATORS.has(operator)) {
      supported = false;
    } else {
      items.push({ kind: 'raw', source: textOf(operation) });
    }
  };

  /** Read a whole ActualText span as cluster glyphs; false if it cannot be. */
  const readCluster = (span: NonNullable<typeof open>): boolean => {
    // Skia may set the font and matrix inside a line's first span, then draws
    // the cluster's glyphs with `Td` / `Tj` only.
    let clusterFont = font;
    let clusterSize = fontSize;
    let clusterShear = shear;
    const pen = { ...at };
    const prefix: TextItem[] = [];
    const units: GlyphUnit[] = [];
    for (const operation of span.inner) {
      const { operator } = operation;
      if (operator === 'Td') {
        pen.lineX += Number(operation.operands[0]?.raw ?? 0);
        pen.lineY += Number(operation.operands[1]?.raw ?? 0);
        pen.pen = pen.lineX;
      } else if (operator === 'Tj') {
        if (!clusterFont?.widthOf || clusterFont.bytesPerCode !== 2) return false;
        for (const token of shownStrings(operation)) {
          for (const code of glyphCodes(token, clusterFont)) {
            const width = (clusterFont.widthOf(code) * clusterSize) / 1000;
            units.push({
              code,
              text: clusterFont.toUnicode?.get(code) ?? null,
              x: pen.pen,
              y: pen.lineY,
              width,
            });
            pen.pen += width;
          }
        }
      } else if (operator === 'Tf' && units.length === 0) {
        clusterFont = fonts.get(operation.operands[0]?.raw ?? '');
        clusterSize = Number(operation.operands[1]?.raw ?? 0);
        prefix.push({ kind: 'raw', source: textOf(operation) });
      } else if (operator === 'Tm' && units.length === 0) {
        pen.lineX = pen.lineY = pen.pen = 0;
        const slant = slantOf(operation);
        clusterShear = slant?.shear ?? 0;
        prefix.push({ kind: 'matrix', source: slant?.upright ?? textOf(operation) });
      } else {
        return false;
      }
    }
    const clusters = clusterFont?.clusters;
    if (!clusterFont || !clusters || clusterSize === 0) return false;

    // Placeholder glyphs (no outline, no advance) draw nothing: leave them out.
    const drawn = units.filter(
      (unit) => !(unit.width < EPSILON && clusters.isBlank(unit.code)),
    );
    if (drawn.length === 0) return false;

    const glyphs: TextItem[] = [];
    const base = {
      kind: 'glyph' as const,
      font: clusterFont,
      fontSize: clusterSize,
      shear: clusterShear,
    };
    const plain =
      clusterShear === 0 &&
      readsAsWritten(drawn, span.text) &&
      drawn.every((unit) => !NONSPACING_MARK.test(unit.text ?? ''));
    if (plain) {
      for (const unit of drawn) {
        glyphs.push({
          ...base,
          codes: [unit.code],
          x: unit.x,
          y: unit.y,
          width: unit.width,
          spanText: null,
          recipe: {
            parts: [{ glyph: unit.code, dx: 0, dy: 0 }],
            text: unit.text as string,
          },
        });
      }
    } else {
      // The cluster's origin is its leftmost advancing glyph (its first base).
      const advancing = drawn.filter((unit) => unit.width >= EPSILON);
      const origin = (advancing.length > 0 ? advancing : drawn).reduce((a, b) =>
        b.x < a.x - EPSILON ? b : a,
      );
      const width = Math.max(...drawn.map((unit) => unit.x + unit.width)) - origin.x;
      const recipe: GlyphRecipe = {
        parts: drawn.map((unit) => ({
          glyph: unit.code,
          dx: (unit.x - origin.x) / clusterSize,
          dy: (unit.y - origin.y) / clusterSize,
        })),
        text: span.text,
      };
      const codes = clusters.codesFor(
        recipe.parts,
        width / clusterSize,
        recipe.text,
        clusterShear,
      );
      if (!codes) return false;
      glyphs.push({
        ...base,
        codes,
        x: origin.x,
        y: origin.y,
        width,
        spanText: span.text,
        recipe,
      });
    }

    font = clusterFont;
    fontSize = clusterSize;
    shear = clusterShear;
    Object.assign(at, pen);
    items.push(...prefix, ...glyphs);
    changed = true;
    return true;
  };

  /** Write the text object's items out again. */
  const write = (): string => {
    const glyphs = items.filter(
      (item): item is Extract<TextItem, { kind: 'glyph' }> => item.kind === 'glyph',
    );
    // Segment number of each glyph: positions are only comparable within one `Tm`.
    const segments = new Map<TextItem, number>();
    let segment = 0;
    for (const item of items) {
      if (item.kind === 'matrix') segment += 1;
      else if (item.kind === 'glyph') segments.set(item, segment);
    }

    const line = { x: 0, y: 0, pen: 0 };
    const out: string[] = [];
    let index = 0;
    for (const item of items) {
      if (item.kind === 'raw') {
        out.push(item.source);
        continue;
      }
      if (item.kind === 'matrix') {
        line.x = line.y = line.pen = 0;
        out.push(item.source);
        continue;
      }
      const next = glyphs[index + 1];
      index += 1;

      // Fold a small offset before the next glyph into this glyph's advance.
      let { codes, width } = item;
      if (
        item.recipe &&
        width >= EPSILON &&
        next &&
        segments.get(next) === segments.get(item) &&
        Math.abs(next.y - item.y) <= POSITION_TOLERANCE
      ) {
        const gap = next.x - (item.x + width);
        const folded = width + gap;
        if (
          Math.abs(gap) > EPSILON &&
          Math.abs(gap) <= MAX_FOLDED_GAP_EMS * item.fontSize &&
          folded >= EPSILON
        ) {
          const refolded = item.font.clusters?.codesFor(
            item.recipe.parts,
            folded / item.fontSize,
            item.recipe.text,
            item.shear,
          );
          if (refolded) {
            codes = refolded;
            width = folded;
            changed = true;
          }
        }
      }

      const targetX = item.x + item.shear * item.y;
      let show = '';
      if (
        Math.abs(targetX - line.pen) > POSITION_TOLERANCE ||
        Math.abs(item.y - line.y) > POSITION_TOLERANCE
      ) {
        show = `${formatNumber(targetX - line.x)} ${formatNumber(item.y - line.y)} Td `;
        line.x = targetX;
        line.y = item.y;
        line.pen = targetX;
      }
      out.push(show + showOperator(codes, item.recipe?.text ?? item.spanText));
      line.pen += width;
    }
    return out.join('\n');
  };

  for (const operation of operations) {
    const { operator } = operation;
    if (operator === 'BT') {
      inText = true;
      begin = operation;
      items = [];
      supported = true;
      changed = false;
      shear = 0;
      frozenDepth = 0;
      open = null;
      at.lineX = at.lineY = at.pen = 0;
      continue;
    }
    if (operator === 'ET') {
      if (open || !begin) return null;
      if (supported) {
        // Writing may fold offsets into advances, which is a change as well.
        const replacement = `\n${write()}\n`;
        if (changed) edits.push({ start: begin.end, end: operation.start, replacement });
      }
      inText = false;
      begin = null;
      continue;
    }
    if (!inText) {
      if (operator === 'Tf') {
        font = fonts.get(operation.operands[0]?.raw ?? '');
        fontSize = Number(operation.operands[1]?.raw ?? 0);
      } else if (operator === 'BDC' || operator === 'BMC') {
        depth += 1;
      } else if (operator === 'EMC') {
        depth -= 1;
        if (depth < 0) return null;
      }
      continue;
    }

    if (operator === 'BDC' || operator === 'BMC') {
      depth += 1;
      const text =
        operator === 'BDC' && operation.operands[0]?.raw === '/Span'
          ? actualTextOfOperation(operation)
          : null;
      if (open) {
        open.inner.push(operation);
      } else if (text && !RTL_PATTERN.test(text) && frozenDepth === 0) {
        open = { operation, text, depth, inner: [] };
      } else {
        // Right-to-left or nested ActualText: keep its glyphs as written.
        if (text !== null || frozenDepth > 0) frozenDepth += 1;
        read(operation);
      }
      continue;
    }
    if (operator === 'EMC') {
      if (open && open.depth === depth) {
        const span = open;
        open = null;
        if (!readCluster(span)) {
          frozenDepth += 1;
          read(span.operation);
          span.inner.forEach(read);
          read(operation);
          frozenDepth -= 1;
        }
      } else if (open) {
        open.inner.push(operation);
      } else {
        if (frozenDepth > 0) frozenDepth -= 1;
        read(operation);
      }
      depth -= 1;
      if (depth < 0) return null;
      continue;
    }
    if (open) open.inner.push(operation);
    else read(operation);
  }

  if (edits.length === 0) return null;
  let next = source;
  for (const edit of edits.sort((a, b) => b.start - a.start)) {
    next = next.slice(0, edit.start) + edit.replacement + next.slice(edit.end);
  }
  return next;
}

const STREAM_ENCODING_KEYS = new Set(['/Length', '/Filter', '/DecodeParms']);

/**
 * Make the text layer read correctly in every viewer.
 *
 * Chromium draws complex-script clusters in visual order and records their
 * logical text in `/ActualText` spans. Viewers disagree on those spans: PDFium
 * (Chrome, Edge, Android) prints a space after each one, while PDFKit
 * (Preview, Safari, iOS) and pdf.js (Firefox) ignore them and read the glyphs,
 * some of which have no Unicode mapping at all. So every cluster is replaced
 * by a glyph that carries the text itself (see `ClusterFont`), synthetic
 * italics are moved from the text matrix into the glyphs, and kerning becomes
 * part of the glyph advances (see `repairStream`). Poppler, MuPDF, PDFium,
 * PDFKit and pdf.js then all read the same text. Right-to-left text is left
 * as Chromium wrote it.
 *
 * Returns the number of content streams changed.
 */
export function repairTextLayer(document: PDFDocument): number {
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
    const next = repairStream(streamText(stream), reader.fontsOf(resources));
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
    // Split content arrays may cut a cluster across streams; leave those alone.
    if (contents instanceof PDFRef) {
      rewrite(contents, page.node.Resources(), 0);
    }
  }

  reader.finalizeFonts();
  return changed;
}
