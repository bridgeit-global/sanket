import { readFileSync } from 'node:fs';
import path from 'node:path';
import { inflateSync } from 'node:zlib';

import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

import {
  PdfFontLoadError,
  clearSelectablePdfFontCache,
  isFontFileBytes,
  loadSelectablePdfFontBytes,
  sanitizePdfText,
  stampSelectableLineBoxes,
} from '@/lib/pdf/selectable-text';

const FONT_PATH = path.resolve(
  process.cwd(),
  'public/fonts/NotoSansDevanagari-Regular.ttf',
);

function inflatePdfStreams(pdfBytes: Uint8Array): string {
  const latin1 = Buffer.from(pdfBytes).toString('latin1');
  const parts: string[] = [latin1];
  const re =
    /\/Filter \/FlateDecode\n\/Length \d+\n>>\nstream\n([\s\S]*?)\nendstream/g;
  let match: RegExpExecArray | null = re.exec(latin1);
  while (match) {
    try {
      parts.push(inflateSync(Buffer.from(match[1]!, 'latin1')).toString('utf8'));
    } catch {
      // Non-deflate payload — ignore.
    }
    match = re.exec(latin1);
  }
  return parts.join('\n');
}

function readFontArrayBuffer(): ArrayBuffer {
  const file = readFileSync(FONT_PATH);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
}

describe('loadSelectablePdfFontBytes', () => {
  beforeEach(() => clearSelectablePdfFontCache());

  it('returns the font when the response is a real TTF', async () => {
    const fontBytes = readFontArrayBuffer();
    const fetchImpl = vi.fn(async () => new Response(fontBytes, { status: 200 }));
    const loaded = await loadSelectablePdfFontBytes(fetchImpl as typeof fetch);
    expect(isFontFileBytes(loaded)).toBe(true);
    expect(fetchImpl).toHaveBeenCalledWith(
      '/fonts/NotoSansDevanagari-Regular.ttf?v=2',
      { redirect: 'error', cache: 'no-cache' },
    );
  });

  it('rejects a 200 HTML login page before pdf-lib sees it', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response('<!doctype html><title>Login</title>', {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        }),
    );
    await expect(
      loadSelectablePdfFontBytes(fetchImpl as typeof fetch),
    ).rejects.toThrow(/returned text\/html.*instead of a font file/);
  });

  it('turns a blocked redirect into a PdfFontLoadError', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(
      loadSelectablePdfFontBytes(fetchImpl as typeof fetch),
    ).rejects.toBeInstanceOf(PdfFontLoadError);
  });

  it('rejects non-OK responses', async () => {
    const fetchImpl = vi.fn(async () => new Response('nope', { status: 404 }));
    await expect(
      loadSelectablePdfFontBytes(fetchImpl as typeof fetch),
    ).rejects.toThrow(/HTTP 404/);
  });
});

describe('sanitizePdfText', () => {
  it('strips emoji while keeping Devanagari and Latin', () => {
    expect(sanitizePdfText('📍 मुंबई Meeting')).toBe(' मुंबई Meeting');
  });
});

describe('stampSelectableLineBoxes', () => {
  it('embeds copyable Unicode text and URL/tel link annotations', async () => {
    const fontFile = readFileSync(FONT_PATH);
    const fontBytes = fontFile.buffer.slice(
      fontFile.byteOffset,
      fontFile.byteOffset + fontFile.byteLength,
    );

    const blank = await PDFDocument.create();
    blank.addPage([595.28, 841.89]); // A4 points
    const blankBytes = await blank.save();

    const remarks =
      'Contact https://maps.google.com/place/abc or +91 98765-43210';

    const stamped = await stampSelectableLineBoxes(
      blankBytes,
      {
        canvasWidth: 794,
        canvasHeight: 400,
        contentWidthMm: 190,
        pageWidthMm: 210,
        pageHeightMm: 297,
        marginMm: 10,
        rootWidthPx: 794,
        rootHeightPx: 400,
        pageSlices: [
          { canvasStartY: 0, canvasEndY: 400, contentTopMm: 40 },
        ],
        header: {
          lines: ['कार्यक्रम', 'Daily Programme'],
          topMm: 10,
          heightMm: 28,
          imageHeightMm: 24,
        },
      },
      fontBytes,
      [
        {
          text: 'नगर परिषद बैठक',
          left: 40,
          top: 20,
          width: 220,
          height: 18,
        },
        {
          text: remarks,
          left: 40,
          top: 50,
          width: 480,
          height: 16,
        },
      ],
    );

    const decoded = inflatePdfStreams(stamped);
    expect(decoded).toContain('/ToUnicode');
    expect(decoded).toContain('<0928>'); // न in ToUnicode CMap
    expect(decoded).toContain('maps.google.com/place/abc');
    expect(decoded).toContain('tel:+919876543210');

    const loadingTask = getDocument({ data: stamped, useSystemFonts: true });
    const pdf = await loadingTask.promise;
    expect(pdf.numPages).toBe(1);

    const page = await pdf.getPage(1);
    const annotations = await page.getAnnotations();
    const uris = annotations
      .filter((a) => a.subtype === 'Link' && typeof a.url === 'string')
      .map((a) => a.url as string);

    expect(uris).toEqual(
      expect.arrayContaining([
        'https://maps.google.com/place/abc',
        'tel:+919876543210',
      ]),
    );
  });
});
